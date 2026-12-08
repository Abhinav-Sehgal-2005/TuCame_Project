from fastapi import FastAPI,HTTPException, Depends
from pymongo import MongoClient
from pydantic import BaseModel, Field, model_validator
from pwdlib import PasswordHash
import jwt
from datetime import datetime, timedelta, timezone,date,time
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jwt.exceptions import InvalidTokenError
from typing import Literal
from fastapi.middleware.cors import CORSMiddleware

bearer_scheme = HTTPBearer()

def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme)):
    
    token = credentials.credentials
    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )
        email = payload.get("sub")
        if email is None:
            raise HTTPException(
                status_code=401,
                detail="Invalid authentication credentials"
            )
        return email
    except InvalidTokenError:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token"
        )
        
        
SECRET_KEY = "replace-this-with-a-long-random-secret"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 30

def create_access_token(data: dict):
    to_encode = data.copy()

    expire = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    to_encode["exp"] = expire

    encoded_jwt = jwt.encode(
        to_encode,
        SECRET_KEY,
        algorithm=ALGORITHM
    )
    
    
    return encoded_jwt


class UserRegister(BaseModel):
            name : str
            email: str
            password: str
            
            
password_hash = PasswordHash.recommended() #it creates an object configure to use a recommended password-hashing algorithm


app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5501",
        "http://localhost:5501"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
@app.get("/")
def home():
    return {"message": "TUCAME backend connected successfully"}

client = MongoClient("mongodb://localhost:27017/")

db = client["TUCAME"]

users_collection = db["users"]

@app.get("/test-db")
def test_db():
    client.admin.command("ping")

    return {
        "message": "MongoDB connection successful"
    }
    
# @app.post("/register")
# def register_user(user: UserRegister):
#     return {
#         "message": "Registration data received",
#         "name": user.name,
#         "email": user.email
#     }

   
@app.post("/register")
def register_user(user: UserRegister):
            existing_user = users_collection.find_one(
                        {"email":user.email}
            )
            if existing_user:
                        raise HTTPException(
                                    status_code =409,
                                    detail="Email already registered"
                        )
            hashed_password = password_hash.hash(user.password)
            
            user_data={
                        "name":user.name,
                        "email":user.email,
                        "password": hashed_password
            }
            
            users_collection.insert_one(user_data)
            
            return {
            "message": "Registration data received",
            "name": user.name,
            "email": user.email
            }


# Now we are going for login


class UserLogin(BaseModel):
    email: str
    password: str
    
    
class ExamSchedule(BaseModel):
    exam_name: str
    exam_date: date
    start_time: time
    end_time: time

    @model_validator(mode="after")
    def validate_exam_time(self):
        if self.end_time <= self.start_time:
            raise ValueError("Exam end time must be after start time")
        return self
    
    
class TravelPreferences(BaseModel):
    purpose: Literal["exam", "travel_tourism"]
    budget: int = Field(gt=0)
    number_of_people: int = Field(ge=1)
    food_required: bool = False
    food_preference: Literal["vegetarian","non_vegetarian","vegan","any"] | None = None
    travel_style: Literal["budget","comfort","luxury","adventure"]
    preferred_destination: Literal["mountains","beaches","cities","nature","historical"] | None = None
    number_of_exams: int | None = Field(default=None,ge=1)
    exams: list[ExamSchedule] | None = None
    
    @model_validator(mode="after")
    def validate_preferences(self):

        # Food preference
        if self.food_required and self.food_preference is None:
            raise ValueError(
                "Food preference is required when food is selected"
            )

        if not self.food_required and self.food_preference is not None:
            raise ValueError(
                "Food preference cannot be provided when food is not required"
            )

        # Examination requirements
        if self.purpose == "exam":

            if self.number_of_exams is None:
                raise ValueError("Please specify the number of examinations")
            if not self.exams:
                raise ValueError("Please provide at least one examination schedule")
            if len(self.exams) != self.number_of_exams:
                raise ValueError("Number of examination schedules must match number_of_exams")
            if self.preferred_destination is not None:
                raise ValueError("Preferred destination is not applicable to examination travel")

        # Travel and tourism requirements
        if self.purpose == "travel_tourism":
            if self.preferred_destination is None:
                raise ValueError("Preferred destination is required for travel and tourism")

            if self.number_of_exams is not None or self.exams is not None:
                raise ValueError("Examination schedules are only applicable to examination travel")
        return self
    
    
@app.post("/login")
def login_user(user : UserLogin):  
    existing_user = users_collection.find_one({"email": user.email})
    if not existing_user:
        raise HTTPException(
            status_code= 401,
            detail = "Invalid email or password" 
            )
        
    is_password_correct = password_hash.verify(
        user.password,
        existing_user["password"]
    )
    
    if not is_password_correct:
        raise HTTPException(
            status_code = 401,
            detail = "Invalid email or password"
        )
    
    access_token = create_access_token(
    data={"sub": existing_user["email"]}
)
    
    return{
        "message": "Login Successful",
        "name": existing_user["name"],
        "email": existing_user["email"],
        "access_token" : access_token,
        "token_type": "bearer"
    }

    
@app.get("/profile")
def get_profile(
    email: str = Depends(get_current_user)
):
    existing_user = users_collection.find_one(
        {"email": email},
        {"password": 0}
    )

    if not existing_user:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    return {
        "name": existing_user["name"],
        "email": existing_user["email"]
    }

@app.put("/travel-preferences")
def save_travel_preferences(preferences: TravelPreferences,email: str = Depends(get_current_user)):
    result = users_collection.update_one(
        {"email": email},
        {"$set": {"travel_preferences": preferences.model_dump(mode="json")}}
        )

    if result.matched_count == 0:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )
    return {
        "message": "Travel preferences saved successfully",
        "travel_preferences": preferences.model_dump(mode="json")
    }
