// Redirect to index if no profile is saved
const savedProfile = localStorage.getItem("planner.profile");
if (!savedProfile) {
  window.location.href = "index.html";
}

// Helper shortcut
const $ = s => document.querySelector(s);

// Summary + status boxes
const summary = $('#summary');
const apiStatus = $('#apiStatus');

// Meal containers
const breakfastList = $('#breakfastList');
const lunchList = $('#lunchList');
const dinnerList = $('#dinnerList');

// Fixed API key (Spoonacular)
const DEFAULT_API_KEY = "b06e49994a054beeb08fd960ea93cc18";

// Clear meals button
$('#clearMealsBtn').addEventListener('dblclick', () => {
  [breakfastList, lunchList, dinnerList].forEach(c => c.innerHTML = '');
  apiStatus.textContent = 'Cleared.';
  apiStatus.className = 'status ok';
});

// Activity factor
function activityFactor(level){
  if (level === 'low') return 1.2;
  if (level === 'moderate') return 1.55;
  if (level === 'high') return 1.725;
  return 1.2;
}

// BMR calculation
function bmr({sex, weightKg, heightCm, age}){
  const base = 10*weightKg + 6.25*heightCm - 5*age;
  return sex === 'M' ? base + 5 : base - 161;
}

// Full calories calculation
function computeTargets({sex, weight, height, age, activity, goal}){
  const BMR = bmr({sex, weightKg:weight, heightCm:height, age});
  const TDEE = BMR * activityFactor(activity);

  let target = TDEE;
  if (goal === 'cut') target = TDEE * 0.85;
  if (goal === 'bulk') target = TDEE * 1.12;

  const kcalBreakfast = Math.round(target * 0.30);
  const kcalLunch     = Math.round(target * 0.40);
  const kcalDinner    = Math.round(target * 0.30);

  const proteinG = Math.round(1.8 * weight);
  const fatG = Math.round(0.8 * weight);
  const kcalPF = proteinG*4 + fatG*9;
  const carbsG = Math.max(0, Math.round((target - kcalPF)/4));

  return {
    BMR: Math.round(BMR),
    TDEE: Math.round(TDEE),
    target: Math.round(target),
    split: { kcalBreakfast, kcalLunch, kcalDinner },
    macros: { proteinG, fatG, carbsG }
  };
}

// ===== Load profile from localStorage =====
const raw = localStorage.getItem('planner.profile');

if (!raw){
  summary.innerHTML = `<div class="kv"><span>Error</span><strong>No saved profile. Go back.</strong></div>`;
} else {
  const profile = JSON.parse(raw);
  const calc = computeTargets(profile);

  // Fill targets
  $('#kcalBreakfast').value = calc.split.kcalBreakfast;
  $('#kcalLunch').value = calc.split.kcalLunch;
  $('#kcalDinner').value = calc.split.kcalDinner;

  summary.innerHTML = `
    <div class="kv"><span>Sex</span><strong>${profile.sex}</strong></div>
    <div class="kv"><span>Weight</span><strong>${profile.weight} kg</strong></div>
    <div class="kv"><span>Height</span><strong>${profile.height} cm</strong></div>
    <div class="kv"><span>Age</span><strong>${profile.age}</strong></div>
    <div class="kv"><span>Activity</span><strong>${profile.activity}</strong></div>
    <div class="kv"><span>Goal</span><strong>${profile.goal}</strong></div>
    <div class="kv"><span>BMR</span><strong>${calc.BMR} kcal</strong></div>
    <div class="kv"><span>TDEE</span><strong>${calc.TDEE} kcal</strong></div>
    <div class="kv"><span>Daily target</span><strong>${calc.target} kcal</strong></div>
    <div class="kv"><span>Daily macros</span>
      <strong>P ${calc.macros.proteinG} g • F ${calc.macros.fatG} g • C ${calc.macros.carbsG} g</strong>
    </div>
    <div class="kv"><span>Meal split</span>
      <strong>Breakfast ${calc.split.kcalBreakfast} • Lunch ${calc.split.kcalLunch} • Dinner ${calc.split.kcalDinner} kcal</strong>
    </div>
  `;
}

// ===== Fetch meals (SPOONACULAR) =====
$('#fetchMealsBtn').addEventListener('click', async () => {
  const key = DEFAULT_API_KEY;

  const kcalB = Number($('#kcalBreakfast').value || 0);
  const kcalL = Number($('#kcalLunch').value || 0);
  const kcalD = Number($('#kcalDinner').value || 0);
  const count = Number($('#count').value || 3);

  if (!kcalB || !kcalL || !kcalD){
    apiStatus.textContent = 'Set kcal targets.';
    apiStatus.className = 'status err';
    return;
  }

  [breakfastList, lunchList, dinnerList].forEach(c => c.innerHTML = '');
  apiStatus.textContent = 'Fetching…';
  apiStatus.className = 'status';

  try {
    await Promise.all([
      fetchSection('breakfast', kcalB, count, key, breakfastList),
      fetchSection('lunch', kcalL, count, key, lunchList),
      fetchSection('dinner', kcalD, count, key, dinnerList)
    ]);

    apiStatus.textContent = 'Loaded meal ideas.';
    apiStatus.className = 'status ok';

  } catch (e){
    apiStatus.textContent = `Request failed: ${e.message}`;
    apiStatus.className = 'status err';
  }
});

// Fetch helper
async function fetchSection(meal, maxKcal, count, key, container){
  const type = meal === 'breakfast' ? 'breakfast' : 'main course';

  const url = new URL('https://api.spoonacular.com/recipes/complexSearch');
  url.searchParams.set('type', type);
  url.searchParams.set('number', String(Math.min(Math.max(count,1),8)));
  url.searchParams.set('addRecipeNutrition', 'true');
  url.searchParams.set('maxCalories', String(Math.round(maxKcal)));
  url.searchParams.set('sort', 'calories');
  url.searchParams.set('apiKey', key);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  const resp = await fetch(url, { signal: controller.signal });
  clearTimeout(timer);

  if (!resp.ok){
    const text = await resp.text();
    throw new Error(`${meal} API ${resp.status}: ${text.slice(0,120)}…`);
  }

  const data = await resp.json();
  const items = data.results || [];

  if (!items.length){
    container.innerHTML = `<div class="kv"><span>${meal}</span><strong>No results under ${maxKcal} kcal.</strong></div>`;
    return;
  }

  items.forEach(r => {
    const title = r.title || 'Recipe';
    const id = r.id;
    const img = r.image || '';
    const nutrients = (r.nutrition || {}).nutrients || [];

    const kcal = getNutr(nutrients, 'Calories');
    const p = getNutr(nutrients, 'Protein');
    const f = getNutr(nutrients, 'Fat');
    const c = getNutr(nutrients, 'Carbohydrates');

    const card = document.createElement('div');
    card.className = 'item';
    card.innerHTML = `
      <img src="${img}" alt="${title}">
      <div class="meta">
        <h3>${title}</h3>
        <div class="kv"><span>Calories</span><strong>${kcal} kcal</strong></div>
        <div class="kv"><span>Protein</span><strong>${p} g</strong></div>
        <div class="kv"><span>Fat</span><strong>${f} g</strong></div>
        <div class="kv"><span>Carbs</span><strong>${c} g</strong></div>

        <div class="badges">
          <span class="badge">meal: ${meal}</span>
          <span class="badge">API: Spoonacular</span>
        </div>

        <div class="links">
          <a class="btn" target="_blank"
             href="https://spoonacular.com/recipes/${slug(title)}-${id}">
             Details
          </a>
        </div>
      </div>
    `;
    container.appendChild(card);
  });
}

function getNutr(arr, name){
  const obj = arr.find(x => x.name === name);
  return obj ? Math.round(obj.amount) : 0;
}

function slug(s){
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'');
}

// PDF export
document.getElementById('downloadPdfBtn').addEventListener('click', () => {
  const now = new Date();
  document.title = `MealPlan_${now.getTime()}`;
  window.print();
});
