// Simple helper to select elements
const $ = s => document.querySelector(s);
const statusBox = $('#status');

// Fixed API key used inside the project
const DEFAULT_API_KEY = "b06e49994a054beeb08fd960ea93cc18";

// Clear all input fields on double-click
$('#clearBtn').addEventListener('dblclick', () => {
  ['sex','weight','height','activity','goal','age'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  statusBox.textContent = 'Cleared.';
  statusBox.className = 'status ok';
});

// Continue button: validate, save to localStorage, go to results page
$('#continueBtn').addEventListener('click', () => {
  try {
    const sex = $('#sex').value;
    const weight = Number($('#weight').value);
    const height = Number($('#height').value);
    const activity = $('#activity').value;
    const goal = $('#goal').value;
    const age = Number($('#age').value || 21); // default age if empty

    // Basic validation for required fields
    if (!sex || !weight || !height || !activity || !goal){
      throw new Error('Please fill in all required fields.');
    }

    // Save profile and API key into localStorage
    const data = { sex, weight, height, activity, goal, age, apiKey: DEFAULT_API_KEY };
    localStorage.setItem('planner.profile', JSON.stringify(data));

    // Navigate to results page
    window.location.href = 'results.html';
  } catch (e){
    statusBox.textContent = e.message;
    statusBox.className = 'status err';
  }
});
