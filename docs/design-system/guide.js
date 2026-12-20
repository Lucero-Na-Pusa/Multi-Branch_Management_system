const root = document.documentElement;
const themePicker = document.querySelector('fieldset');
const logo = document.querySelector('.brand img');

function setTheme(theme) {
  root.dataset.theme = theme;
  logo.src = '../identity/pila.svg' + (theme === 'dark' ? '#reverse' : '');
  themePicker.querySelector('[value="' + theme + '"]').checked = true;
}

let theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
try {
  const saved = localStorage.getItem('pila-guide-theme');
  if (saved === 'light' || saved === 'dark') theme = saved;
} catch { /* Local file storage may be disabled. */ }
setTheme(theme);
themePicker.addEventListener('change', event => {
  setTheme(event.target.value);
  try { localStorage.setItem('pila-guide-theme', root.dataset.theme); }
  catch { /* Keep the selection for this visit. */ }
});

const picker = document.querySelector('select');
const ticket = document.querySelector('.ticket');
function updateTicket() {
  const status = picker.value.toLowerCase();
  const example = document.querySelector('.status-row [data-status="' + status + '"]');
  ticket.dataset.status = status;
  ticket.querySelector('.badge span').textContent = picker.value;
  ticket.querySelector('use').setAttribute('href', example.querySelector('use').getAttribute('href'));
}
picker.addEventListener('change', updateTicket);
updateTicket();

const feedback = document.querySelector('.feedback');
let timer;
for (const swatch of document.querySelectorAll('[data-color]')) {
  const token = '--' + swatch.dataset.color;
  const hex = getComputedStyle(root).getPropertyValue(token).trim().toUpperCase();
  swatch.style.setProperty('--swatch', 'var(' + token + ')');
  swatch.setAttribute('aria-label', 'Copy ' + swatch.textContent.trim() + ' ' + hex);
  swatch.querySelector('small').textContent = hex;
  swatch.addEventListener('click', async () => {
    clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(hex);
      feedback.textContent = 'Copied ' + hex;
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(swatch.querySelector('small'));
      feedback.textContent = 'Selected ' + hex + ' for manual copying';
    }
    timer = setTimeout(() => { feedback.textContent = ''; }, 2500);
  });
}
