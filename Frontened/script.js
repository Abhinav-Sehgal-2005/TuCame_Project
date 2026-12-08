const $ = (selector, parent = document) => parent.querySelector(selector);
const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];

const storage = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage is optional. */ } }
};
const escapeHTML = value => String(value).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
const formatINR = value => value >= 20000 ? '₹20,000+' : '₹' + Number(value).toLocaleString('en-IN');

const menuButton = $('.menu-toggle');
const nav = $('.main-nav');
menuButton?.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  menuButton.setAttribute('aria-expanded', String(open));
});
$$('.main-nav a').forEach(link => link.addEventListener('click', () => {
  nav.classList.remove('open'); menuButton?.setAttribute('aria-expanded', 'false');
}));

const toast = $('#app-toast');
let toastTimer;
function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
}

const slider = $('#budget-slider');
const budgetValue = $('#budget-value');

function updateBudgetValue() {
    if (slider && budgetValue) {
        budgetValue.textContent = formatINR(slider.value);
    }
}

slider?.addEventListener('input', updateBudgetValue);

updateBudgetValue();
// ============================================
// INITIALIZE TRAVEL AND EXAMINATION DATES
// ============================================

const today = new Date();

const minimumDate = new Date(
    today.getTime() - today.getTimezoneOffset() * 60000
)
    .toISOString()
    .slice(0, 10);

// Apply the minimum date to every date input.
$$('input[type="date"]').forEach(input => {
    input.min = minimumDate;
});

// Set today's date for the tourism planner.
const tourDate = $('#tour-date');

if (tourDate) {
    tourDate.value = minimumDate;
}

let savedTrips = storage.get('tucami-saved-trips', []);
let account = storage.get('tucami-account', null);
function syncSavedButtons() {
  $$('.trip-card').forEach(card => {
    const name = card.dataset.trip;
    const button = $('.save-button', card);
    const saved = savedTrips.some(trip => trip.name === name);
    button.textContent = saved ? '♥' : '♡';
    button.classList.toggle('is-saved', saved);
    button.setAttribute('aria-label', (saved ? 'Remove ' : 'Save ') + name + ' trip');
  });
}
function saveTrip(trip) {
  const exists = savedTrips.some(item => item.name === trip.name);
  savedTrips = exists ? savedTrips.filter(item => item.name !== trip.name) : [...savedTrips, trip];
  storage.set('tucami-saved-trips', savedTrips);
  syncSavedButtons();
  showToast(exists ? trip.name + ' removed from saved trips.' : trip.name + ' saved to this device.');
}
$$('.save-button').forEach(button => button.addEventListener('click', () => {
  const card = button.closest('.trip-card');
  saveTrip({ name: card.dataset.trip, route: $('.trip-meta span', card).textContent, createdAt: Date.now() });
}));

function updateAccountUI() {
  const button = $('#account-button');
  if (!button) return;

  const isLoggedIn = Boolean(storage.get('tucami-access-token', null));

  if (account?.name && isLoggedIn) {
    button.textContent = 'Hi, ' + account.name.split(' ')[0];
    button.classList.add('account-signed');
    button.setAttribute('aria-label', 'Show account details');
  } else {
    button.textContent = 'Login';
    button.classList.remove('account-signed');
    button.setAttribute('aria-label', 'Login');
  }
}
$('#logout-button')?.addEventListener('click', () => {
  // Remove the locally stored authentication token.
  localStorage.removeItem('tucami-access-token');

  // Remove the locally stored account details.
  localStorage.removeItem('tucami-account');

  // Update the JavaScript account variable.
  account = null;

  // Refresh the Login button.
  updateAccountUI();

  // Close the modal.
  closeAccount();

  // Notify the user.
  showToast('You have been logged out.');
});
const accountModal = $('#account-modal');
const openAccount = () => {
  const isLoggedIn = Boolean(
    storage.get('tucami-access-token', null)
  );

  // Show Logout only when a token exists.
  const logoutButton = $('#logout-button');

  if (logoutButton) {
    logoutButton.hidden = !isLoggedIn;
  }

  // Reset the form to Login mode.
  accountMode = 'login';

  const nameLabel = $('#account-name-label');
  const nameInput = $('#account-name');
  const passwordInput = $('#account-password');
  const submitButton = $('#account-submit');
  const toggleButton = $('#account-mode-toggle');
  const switchText = $('.account-switch');

  if (nameLabel) nameLabel.hidden = true;
  if (nameInput) {
    nameInput.required = false;
    nameInput.value = '';
  }

  if (passwordInput) {
    passwordInput.value = '';
    passwordInput.autocomplete = 'current-password';
  }

  if (submitButton) {
    submitButton.innerHTML = 'Login <span>→</span>';
  }

  if (toggleButton) toggleButton.textContent = 'Register';

  if (switchText) {
    switchText.firstChild.textContent = "Don't have an account? ";
  }

  $('#account-error').textContent = '';

  accountModal.hidden = false;
  accountModal.style.removeProperty('display');

  $('#account-email').focus();
};
const closeAccount = () => {
  accountModal.hidden = true;
  accountModal.style.display = 'none';
};
$('#account-button')?.addEventListener('click', openAccount);
$('.modal-close')?.addEventListener('click', closeAccount);
accountModal?.addEventListener('click', event => { if (event.target === accountModal) closeAccount(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !accountModal.hidden) closeAccount(); });
// ============================================
// AUTHENTICATION: REGISTRATION AND LOGIN
// ============================================

// By default, the account modal opens in Login mode.
let accountMode = 'login';

// Switch between Login and Register.
$('#account-mode-toggle')?.addEventListener('click', () => {
  const nameLabel = $('#account-name-label');
  const nameInput = $('#account-name');
  const passwordInput = $('#account-password');
  const submitButton = $('#account-submit');
  const toggleButton = $('#account-mode-toggle');
  const switchText = $('.account-switch');

  // Clear any previous error.
  $('#account-error').textContent = '';

  if (accountMode === 'login') {
    // Switch to Registration mode.
    accountMode = 'register';

    nameLabel.hidden = false;
    nameInput.required = true;

    passwordInput.autocomplete = 'new-password';
    submitButton.innerHTML = 'Register <span>→</span>';

    toggleButton.textContent = 'Login';
    switchText.firstChild.textContent = 'Already have an account? ';

  } else {
    // Switch back to Login mode.
    accountMode = 'login';

    nameLabel.hidden = true;
    nameInput.required = false;
    nameInput.value = '';

    passwordInput.autocomplete = 'current-password';
    submitButton.innerHTML = 'Login <span>→</span>';

    toggleButton.textContent = 'Register';
    switchText.firstChild.textContent = "Don't have an account? ";
  }
});


// Submit the registration or login form.
$('#account-form')?.addEventListener('submit', async event => {
  event.preventDefault();

  const name = $('#account-name').value.trim();
  const email = $('#account-email').value.trim();
  const password = $('#account-password').value;

  const errorElement = $('#account-error');
  const submitButton = $('#account-submit');

  errorElement.textContent = '';

  // Disable the button while the request is processing.
  submitButton.disabled = true;

  const originalButtonText =
    accountMode === 'register' ? 'Register' : 'Login';

  submitButton.textContent = 'Please wait...';

  try {
    // Choose the correct backend endpoint.
    const endpoint =
      accountMode === 'register'
        ? '/register'
        : '/login';

    // Build the request body.
    const requestBody =
      accountMode === 'register'
        ? { name, email, password }
        : { email, password };

    // Send the request to FastAPI.
    const response = await fetch(
      `http://127.0.0.1:8000${endpoint}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      }
    );

    // Read the response from FastAPI.
    const data = await response.json();

    // Handle unsuccessful requests.
    if (!response.ok) {
      const message =
        typeof data.detail === 'string'
          ? data.detail
          : JSON.stringify(data.detail || 'Something went wrong.');

      throw new Error(message);
    }

    // Registration succeeded.
    if (accountMode === 'register') {
      showToast('Registration successful! Please log in.');

      // Switch to Login mode after successful registration.
      accountMode = 'login';

      $('#account-name-label').hidden = true;
      $('#account-name').required = false;
      $('#account-name').value = '';

      $('#account-password').value = '';
      $('#account-password').autocomplete = 'current-password';

      $('#account-submit').innerHTML = 'Login <span>→</span>';
      $('#account-mode-toggle').textContent = 'Register';

      $('.account-switch').firstChild.textContent =
        "Don't have an account? ";

      return;
    }

    // Login succeeded.
    // Your FastAPI login endpoint returns access_token.
    if (!data.access_token) {
      throw new Error('Login succeeded, but the server did not return a token.');
    }

    // Store the JWT token separately from account display information.
    storage.set('tucami-access-token', data.access_token);

    // Keep the user's display information in local storage.
    // This is for the interface, not proof of authentication.
    account = {
      name: data.name || name || email.split('@')[0],
      email
    };

    storage.set('tucami-account', account);

    updateAccountUI();
    closeAccount();

    showToast('Welcome to TUCAME, ' + account.name.split(' ')[0] + '!');

  } catch (error) {
    // Display the error returned by FastAPI or a network failure.
    errorElement.textContent =
      error.message === 'Failed to fetch'
        ? 'Cannot connect to the backend. Make sure FastAPI is running.'
        : error.message;

  } finally {
    // Re-enable the button.
    submitButton.disabled = false;

    // Restore the button label if the form is still in the same mode.
    if (accountMode === 'login') {
      submitButton.innerHTML = 'Login <span>→</span>';
    } else {
      submitButton.innerHTML = 'Register <span>→</span>';
    }
  }
});

const plans = [
  { mode: 'Smart Saver', note: 'Lowest estimated spend', share: .58, tags: ['bus / train', 'budget stay', 'local food'] },
  { mode: 'Balanced Route', note: 'Comfort and cost in balance', share: .78, tags: ['fast route', 'simple stay', 'flexible'] },
  { mode: 'Easy Pace', note: 'More room in the plan', share: .94, tags: ['comfort', 'extra time', 'local picks'] }
];
function createResultCard(plan, index, details) {
  const amount = Math.max(900, Math.round((details.budget * plan.share) / 100) * 100);
  const tripName = details.to + ' — ' + plan.mode;
  const tags = plan.tags.map(tag => '<span>' + tag + '</span>').join('');
  return '<article class="result-card"><span class="recommendation">' + (index === 1 ? 'BEST MATCH' : 'OPTION') + '</span><h3 class="mode">' + plan.mode + '</h3><p class="detail">' + plan.note + '</p><p class="price">' + formatINR(amount) + ' <span>estimated total</span></p><div class="tag-row">' + tags + '</div><button type="button" data-name="' + escapeHTML(tripName) + '" data-route="' + escapeHTML(details.from + ' → ' + details.to) + '">Save this option</button></article>';
}
function showResults(details) {
  const results = $('#planner-results');
  $('#result-summary').textContent = details.from + ' to ' + details.to + ' · ' + details.travelers + ' · ' + details.duration + ' · budget up to ' + formatINR(details.budget);
  $('#result-cards').innerHTML = plans.map((plan, index) => createResultCard(plan, index, details)).join('');
  $$('#result-cards button').forEach(button => button.addEventListener('click', () => {
    saveTrip({ name: button.dataset.name, route: button.dataset.route, createdAt: Date.now() });
    button.textContent = savedTrips.some(item => item.name === button.dataset.name) ? 'Saved to your trips ✓' : 'Save this option';
  }));
  results.hidden = false;
  results.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
// ============================================
// SWITCH BETWEEN EXAM TRAVEL AND TOURISM
// ============================================

const purposeOptions = $$('input[name="travel-purpose"]');

const examFields = $('#exam-fields');
const tourFields = $('#tour-fields');

function updatePurposeFields() {
    const selectedPurpose = $(
        'input[name="travel-purpose"]:checked'
    )?.value;

    const isExam = selectedPurpose === 'exam';

    // Show the selected journey-purpose section.
    if (examFields) {
        examFields.hidden = !isExam;
    }

    if (tourFields) {
        tourFields.hidden = isExam;
    }

    // Disable inputs inside the hidden section.
    [examFields, tourFields].forEach(section => {
        if (!section) return;

        $$('input, select, textarea', section).forEach(field => {
            field.disabled = section.hidden;
        });
    });

    // Require examination fields only for exam travel.
    if (examFields) {
        $$('#exam-fields input, #exam-fields select').forEach(field => {
            field.required = isExam;
        });
    }

    // Require tourism fields only for tourism.
    if (tourFields) {
        $$('#tour-fields input, #tour-fields select').forEach(field => {
            field.required = !isExam;
        });
    }
}

// Update fields when the user changes the journey purpose.
purposeOptions.forEach(input => {
    input.addEventListener('change', updatePurposeFields);
});

// Initialize the form.
updatePurposeFields();
// ============================================
// TRIP PLANNER FORM SUBMISSION
// ============================================

$('#trip-form')?.addEventListener('submit', async event => {
    event.preventDefault();

    const selectedPurpose = $(
        'input[name="travel-purpose"]:checked'
    )?.value;

    const journeyType = $(
        'input[name="journey-type"]:checked'
    )?.value;

    const token = storage.get('tucami-access-token', null);

    // ========================================
    // EXAM TRAVEL
    // ========================================

    if (selectedPurpose === 'exam') {
        const examName = $('#exam-name').value.trim();
        const examDate = $('#exam-date').value;
        const startTime = $('#exam-start-time').value;
        const endTime = $('#exam-end-time').value;

        const from = $('#exam-from').value.trim();
        const centre = $('#exam-centre').value.trim();

        const numberOfPeople = Number($('#exam-travelers').value);
        const budget = Number($('#exam-budget').value);

        if (endTime <= startTime) {
            showToast('The exam end time must be later than its start time.');
            return;
        }

        if (
            !examName ||
            !examDate ||
            !startTime ||
            !endTime ||
            !from ||
            !centre ||
            !Number.isFinite(numberOfPeople) ||
            numberOfPeople < 1 ||
            !Number.isFinite(budget) ||
            budget <= 0
        ) {
            showToast('Please complete all examination travel fields.');
            return;
        }

        // Authentication is required to save preferences.
        if (!token) {
            showToast('Please log in before saving your travel preferences.');
            openAccount();
            return;
        }

        const preferences = {
            purpose: 'exam',
            budget: budget,
            number_of_people: numberOfPeople,
            food_required: false,
            travel_style: 'budget',
            preferred_destination: null,
            number_of_exams: 1,
            exams: [
                {
                    exam_name: examName,
                    exam_date: examDate,
                    start_time: startTime,
                    end_time: endTime
                }
            ]
        };

        try {
            await saveTravelPreferences(preferences);

            $('.form-result').textContent =
                `Exam travel details saved. ${from} → ${centre}. ` +
                `Journey type: ${journeyType === 'return' ? 'Return' : 'One-way'}.`;

            showToast('Your examination travel preferences were saved.');

        } catch (error) {
            showToast(error.message);
        }

        return;
    }

    // ========================================
    // GENERAL TOURISM
    // ========================================

    const from = $('#from').value.trim();
    const to = $('#to').value.trim();
    const travelDate = $('#tour-date').value;

    const numberOfPeople = Number($('#tour-travelers').value);
    const duration = $('#tour-duration').value;

    const budget = Number($('#budget-slider').value);
    const travelStyle = $('#tour-travel-style').value;

    if (!from || !to || !travelDate) {
        showToast('Please enter your starting point, destination, and travel date.');
        return;
    }

    if (from.toLowerCase() === to.toLowerCase()) {
        showToast('Your starting point and destination must be different.');
        return;
    }

    const durationText =
        duration === '7' ? '7 days' :
        duration === '1' ? '1 day' :
        `${duration} days`;

    const journeyLabel =
        journeyType === 'return' ? 'Return journey' : 'One-way journey';

    const details = {
        from,
        to,
        travelDate,
        travelers: `${numberOfPeople} traveller${numberOfPeople === 1 ? '' : 's'}`,
        duration: `${durationText} · ${journeyLabel}`,
        budget,
        travelStyle
    };

    // Display the initial travel options.
    $('.form-result').textContent =
        `Planning ${journeyLabel.toLowerCase()} from ${from} to ${to}.`;

    showResults(details);

    // Require login before saving preferences to the backend.
    if (!token) {
        showToast('Log in to save your travel preferences.');
        return;
    }

    const destinationText = to.toLowerCase();

    let preferredDestination = 'cities';

    if (
        destinationText.includes('mountain') ||
        destinationText.includes('mussoorie') ||
        destinationText.includes('manali') ||
        destinationText.includes('shimla')
    ) {
        preferredDestination = 'mountains';
    } else if (
        destinationText.includes('beach') ||
        destinationText.includes('goa')
    ) {
        preferredDestination = 'beaches';
    } else if (
        destinationText.includes('nature') ||
        destinationText.includes('forest')
    ) {
        preferredDestination = 'nature';
    } else if (
        destinationText.includes('historical') ||
        destinationText.includes('jaipur') ||
        destinationText.includes('agra')
    ) {
        preferredDestination = 'historical';
    }

    const preferences = {
        purpose: 'travel_tourism',
        budget,
        number_of_people: numberOfPeople,
        food_required: false,
        travel_style: mapTravelStyle(travelStyle),
        preferred_destination: preferredDestination
    };

    try {
        await saveTravelPreferences(preferences);

        showToast('Your travel preferences were saved successfully.');

    } catch (error) {
        showToast(error.message);
    }
});
// ============================================
// AUTHENTICATED API REQUEST HELPER
// ============================================

async function authenticatedFetch(endpoint, options = {}) {
  const token = storage.get('tucami-access-token', null);

  if (!token) {
    throw new Error('Please log in to continue.');
  }

  const response = await fetch(
    `http://127.0.0.1:8000${endpoint}`,
    {
      ...options,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${token}`
      }
    }
  );

  if (response.status === 401) {
    throw new Error('Your session has expired. Please log in again.');
  }

  return response;
}

// ============================================
// CONVERT FRONTEND TRAVEL STYLE TO BACKEND VALUE
// ============================================

function mapTravelStyle(style) {

    const travelStyleMap = {
        balanced: 'comfort',
        lowest_cost: 'budget',
        faster: 'comfort',
        flexible: 'adventure'
    };

    return travelStyleMap[style] || 'comfort';
}


// ============================================
// SAVE TRAVEL PREFERENCES TO FASTAPI
// ============================================

async function saveTravelPreferences(preferences) {

    const response = await authenticatedFetch(
        '/travel-preferences',
        {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(preferences)
        }
    );

    const data = await response.json();

    if (!response.ok) {

        throw new Error(
            typeof data.detail === 'string'
                ? data.detail
                : JSON.stringify(
                    data.detail || 'Unable to save travel preferences.'
                )
        );

    }

    return data;
}
// ============================================
// TEST PROTECTED PROFILE ENDPOINT
// ============================================

async function testProfile() {
  // Retrieve the JWT token from local storage.
  const token = storage.get('tucami-access-token', null);

  if (!token) {
    console.log('Please log in before testing your profile.');
    return;
  }

  try {
    // Send the token to the protected FastAPI endpoint.
    const response = await fetch('http://127.0.0.1:8000/profile', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('Profile request failed:', data);
      return;
    }

    console.log('Authenticated profile:', data);

  } catch (error) {
    console.error('Could not connect to the backend:', error);
  }
}

// Run the test manually from the browser console:
// testProfile()
// ============================================
// GOOGLE MAPS: ROUTE AND DIRECTIONS
// ============================================

let tripMap;
let startMarker;
let destinationMarker;
let routeUpdateTimer;
let routeRequestNumber = 0;

async function initGoogleMap() {
const mapElement = document.getElementById('trip-map');
const mapMessage = document.getElementById('map-message');
const routeDetails = document.getElementById('route-details');

if (!mapElement) return;
try {
    const { Map } = await google.maps.importLibrary('maps');
    const { AdvancedMarkerElement } =
        await google.maps.importLibrary('marker');
    // Load the Routes library.
    const { Route } = await google.maps.importLibrary('routes');
    const greaterNoida = {
        lat: 28.4744,
        lng: 77.5040
    };
    // Create the map.
    tripMap = new Map(mapElement, {
        center: greaterNoida,
        zoom: 10,
        mapId: 'DEMO_MAP_ID',
        mapTypeControl: true,
        fullscreenControl: true,
        streetViewControl: false
    });
    // Create the starting-location marker.
    startMarker = new AdvancedMarkerElement({
        map: tripMap,
        position: greaterNoida,
        title: 'Starting location'
    });
    // Create the destination marker.
    destinationMarker = new AdvancedMarkerElement({
        map: tripMap,
        title: 'Destination'
    });
    if (mapMessage) {
        mapMessage.textContent =
            'Google Maps connected. Enter your starting point and destination.';
    }
    // Update the route when locations change.
    const fromInput = document.getElementById('from');
    const toInput = document.getElementById('to');
    function scheduleRouteUpdate() {
        clearTimeout(routeUpdateTimer);
        routeUpdateTimer = setTimeout(() => {
            updateTripRoute();
        }, 700);
    }
    [fromInput, toInput].forEach(input => {
        if (!input) return;
        input.addEventListener('change', scheduleRouteUpdate);
        input.addEventListener('blur', scheduleRouteUpdate);
        input.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                scheduleRouteUpdate();
            }
        });
    });
    // Calculate the initial route.
    await updateTripRoute();
} catch (error) {
    console.error('Google Maps initialization failed:', error);
    if (mapMessage) {
        mapMessage.textContent =
            'Google Maps could not initialize. Check your API settings.';
    }
    if (routeDetails) {
        routeDetails.innerHTML =
            '<p>Unable to load the map or directions.</p>';
    }
}

}

async function updateTripRoute() {
const fromInput = document.getElementById('from');
const toInput = document.getElementById('to');
const mapMessage = document.getElementById('map-message');
const routeDetails = document.getElementById('route-details');

if (!tripMap || !startMarker || !destinationMarker) {
    console.error('Google Maps has not finished initializing.');
    if (mapMessage) {
        mapMessage.textContent =
            'The map is not ready. Please reload the page.';
    }
    return;
}
if (!fromInput || !toInput) return;
const origin = fromInput.value.trim();
const destination = toInput.value.trim();
// Identify this request so an older response cannot overwrite a newer one.
const requestNumber = ++routeRequestNumber;
if (!origin || !destination) {
    if (startMarker) startMarker.map = null;
    if (destinationMarker) destinationMarker.map = null;
    if (mapMessage) {
        mapMessage.textContent =
            'Enter both locations to display your route.';
    }
    if (routeDetails) {
        routeDetails.innerHTML =
            '<p>Enter your starting point and destination to see directions.</p>';
    }
    return;
}
if (origin.toLowerCase() === destination.toLowerCase()) {
    if (startMarker) startMarker.map = null;
    if (destinationMarker) destinationMarker.map = null;
    if (mapMessage) {
        mapMessage.textContent =
            'Choose two different locations.';
    }
    if (routeDetails) {
        routeDetails.innerHTML =
            '<p>Your starting point and destination must be different.</p>';
    }
    return;
}
if (mapMessage) {
    mapMessage.textContent = 'Calculating your driving route...';
}
if (routeDetails) {
    routeDetails.innerHTML =
        '<p>Finding the driving route...</p>';
}
try {
    const { Route } =
        await google.maps.importLibrary('routes');
    const result = await Route.computeRoutes({
    origin: origin,
    destination: destination,
    travelMode: 'DRIVING',
    fields: [
        'path',
        'legs',
        'distanceMeters',
        'durationMillis'
    ]
});
    // Ignore results from outdated requests.
    if (requestNumber !== routeRequestNumber) return;
    const route = result.routes?.[0];
    if (!route) {
        throw new Error('Google Maps returned no routes.');
    }
    // Remove the previous route before drawing the new one.
    if (tripMap.routePolyline) {
        tripMap.routePolyline.setMap(null);
    }
    // Draw the route on the existing map.
    const path = route.path;
    if (!path || path.length === 0) {
        throw new Error('The route did not contain a drawable path.');
    }
    tripMap.routePolyline = new google.maps.Polyline({
        path,
        map: tripMap,
        strokeColor: '#dc6b3d',
        strokeOpacity: 0.9,
        strokeWeight: 5
    });
    // Position the markers at the route's endpoints.
    const startPosition = path[0];
    const endPosition = path[path.length - 1];
    startMarker.position = startPosition;
    startMarker.map = tripMap;
    destinationMarker.position = endPosition;
    destinationMarker.map = tripMap;
    // Zoom the map to show the complete route.
    const bounds = new google.maps.LatLngBounds();
    path.forEach(point => bounds.extend(point));
    tripMap.fitBounds(bounds, 50);
    // Format distance and duration.
    const distanceKm = route.distanceMeters / 1000;
    const distanceText = distanceKm >= 100
        ? `${Math.round(distanceKm)} km`
        : `${distanceKm.toFixed(1)} km`;
    const totalMinutes = Math.round(
        route.durationMillis / 60000
    );
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    let durationText = '';
    if (hours > 0) {
        durationText += `${hours} hr `;
    }
    if (minutes > 0 || hours === 0) {
        durationText += `${minutes} min`;
    }
    if (routeDetails) {
        routeDetails.innerHTML = `
            <p><strong>Starting point:</strong> ${escapeHTML(origin)}</p>
            <p><strong>Destination:</strong> ${escapeHTML(destination)}</p>
            <hr style="border:0; border-top:1px solid #dce3dd; margin:10px 0;">
            <p><strong>Driving distance:</strong> ${escapeHTML(distanceText)}</p>
            <p><strong>Estimated driving time:</strong> ${escapeHTML(durationText.trim())}</p>
        `;
    }
    if (mapMessage) {
        mapMessage.textContent = 'Route updated successfully.';
    }
} catch (error) {
    // Ignore errors from outdated requests.
    if (requestNumber !== routeRequestNumber) return;
    console.error('Google Maps Routes API error:', error);
    if (tripMap.routePolyline) {
        tripMap.routePolyline.setMap(null);
    }
    startMarker.map = null;
    destinationMarker.map = null;
    if (mapMessage) {
        mapMessage.textContent ='Could not calculate the route. Check the console for details.';
    }
    if (routeDetails) {
        routeDetails.innerHTML ='<p>No route found. Check the locations and try again.</p>';
    }
}

}