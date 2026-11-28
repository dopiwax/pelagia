'use strict';

const tabs = [...document.querySelectorAll('.zone-tab')];
const tablist = document.querySelector('.zone-tabs');
const mobileTabs = window.matchMedia('(max-width: 760px)');
const mobileMenu = window.matchMedia('(max-width: 650px)');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let visibleZone = '';
let zoneAnimation;

function selectZone(zone, { focus = false, updateAddress = false } = {}) {
  const selected = tabs.find((tab) => tab.dataset.zone === zone) ?? tabs[0];
  if (focus) selected.focus();
  if (selected.dataset.zone === visibleZone) return;

  const animate = Boolean(visibleZone) && !reduceMotion.matches;
  visibleZone = selected.dataset.zone;
  for (const tab of tabs) {
    const active = tab === selected;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
  }

  zoneAnimation?.cancel();
  const panel = document.getElementById(selected.getAttribute('aria-controls'));
  if (animate && typeof panel.animate === 'function') {
    zoneAnimation = panel.animate(
      [{ opacity: .72 }, { opacity: 1 }],
      { duration: 320, easing: 'ease-out' },
    );
  }

  if (updateAddress) {
    const url = new URL(location.href);
    url.searchParams.set('zone', visibleZone);
    try { history.replaceState(null, '', url); } catch {}
  }
}

function restoreZone() {
  selectZone(new URLSearchParams(location.search).get('zone'));
}

function syncOrientation() {
  tablist.setAttribute('aria-orientation', mobileTabs.matches ? 'horizontal' : 'vertical');
}

tablist.addEventListener('click', (event) => {
  const tab = event.target.closest('.zone-tab');
  if (tab) selectZone(tab.dataset.zone, { updateAddress: true });
});

tablist.addEventListener('keydown', (event) => {
  const currentIndex = tabs.indexOf(event.target);
  if (currentIndex < 0) return;
  const [previous, next] = mobileTabs.matches ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
  let targetIndex;
  switch (event.key) {
    case previous: targetIndex = (currentIndex + tabs.length - 1) % tabs.length; break;
    case next: targetIndex = (currentIndex + 1) % tabs.length; break;
    case 'Home': targetIndex = 0; break;
    case 'End': targetIndex = tabs.length - 1; break;
    default: return;
  }
  event.preventDefault();
  selectZone(tabs[targetIndex].dataset.zone, { focus: true, updateAddress: true });
});

mobileTabs.addEventListener('change', syncOrientation);
window.addEventListener('popstate', restoreZone);
syncOrientation();
restoreZone();

const nav = document.querySelector('#nav');
const navToggle = document.querySelector('.nav-toggle');

function setMenu(open) {
  nav.classList.toggle('is-open', open);
  navToggle.setAttribute('aria-expanded', String(open));
  navToggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
}

navToggle.addEventListener('click', () => setMenu(navToggle.getAttribute('aria-expanded') !== 'true'));
nav.addEventListener('click', (event) => {
  if (!event.target.closest('a') || !mobileMenu.matches) return;
  setMenu(false);
  const target = document.querySelector(event.target.closest('a').hash + ' h2');
  if (!target) return;
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
});
mobileMenu.addEventListener('change', () => setMenu(false));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && navToggle.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    navToggle.focus();
  }
});

const photo = document.querySelector('[data-reveal]');
let photoAnimation;
if ('IntersectionObserver' in window && typeof photo.animate === 'function') {
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    if (reduceMotion.matches) return;
    photoAnimation = photo.animate(
      [{ transform: 'translateY(15px)', opacity: .72 }, { transform: 'translateY(0)', opacity: 1 }],
      { duration: 360, easing: 'ease-out' },
    );
  }, { threshold: .2 });
  observer.observe(photo);
}
reduceMotion.addEventListener('change', (event) => {
  if (event.matches) {
    zoneAnimation?.cancel();
    photoAnimation?.cancel();
  }
});

const sessions = {
  fri: { label: 'Пятница', times: ['15:00', '17:30', '19:00'] },
  sat: { label: 'Суббота', times: ['12:00', '14:00', '16:30'] },
  sun: { label: 'Воскресенье', times: ['11:00', '13:00', '15:30'] },
};
const storageKey = 'pelagia-visit-v1';
const dialog = document.querySelector('#visit-dialog');
const form = document.querySelector('#planner');
const times = document.querySelector('#times');
const success = document.querySelector('#confirmation');
const saveStatus = document.querySelector('#saved-plan');
let plan = readPlan();

function readPlan() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey));
    if (data && Object.hasOwn(sessions, data.day) && sessions[data.day].times.includes(data.time)) {
      return data;
    }
  } catch {}
  return null;
}

function sessionLabel({ day, time }) {
  return `${sessions[day].label}, ${time}`;
}

function getSelection() {
  const values = new FormData(form);
  return { day: values.get('day'), time: values.get('time') };
}

function renderTimes(day, preferredTime) {
  times.replaceChildren(...sessions[day].times.map((time, index) => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'time';
    input.value = time;
    input.checked = preferredTime ? time === preferredTime : index === 0;
    const text = document.createElement('span');
    text.textContent = time;
    label.append(input, text);
    return label;
  }));
}

function renderSummary() {
  document.querySelector('#session-summary').textContent = sessionLabel(getSelection());
}

function renderSaved(stored = true) {
  saveStatus.hidden = !plan;
  if (plan) {
    const label = stored ? 'Сохранённый план' : 'Выбранный сеанс';
    saveStatus.textContent = `${label}: ${sessionLabel(plan)}`;
  }
}

function editPlan() {
  const existing = plan ?? { day: 'fri', time: sessions.fri.times[0] };
  form.querySelector(`[name="day"][value="${existing.day}"]`).checked = true;
  renderTimes(existing.day, existing.time);
  renderSummary();
  form.hidden = false;
  success.hidden = true;
}

document.querySelector('.plan-trigger').addEventListener('click', () => {
  editPlan();
  dialog.showModal();
});

form.addEventListener('change', (event) => {
  if (event.target.name === 'day') renderTimes(event.target.value);
  renderSummary();
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  plan = getSelection();
  let stored = true;
  try { localStorage.setItem(storageKey, JSON.stringify(plan)); }
  catch { stored = false; }
  renderSaved(stored);
  const title = document.querySelector('#confirmed-title');
  title.textContent = stored ? 'План сохранён' : 'Сеанс выбран';
  document.querySelector('#confirmed-session').textContent = sessionLabel(plan);
  form.hidden = true;
  success.hidden = false;
  title.focus();
});

document.querySelector('#change-plan').addEventListener('click', () => {
  editPlan();
  form.querySelector('[name="day"]:checked').focus();
});

for (const button of dialog.querySelectorAll('.close-dialog, #finish')) {
  button.addEventListener('click', () => dialog.close());
}
dialog.addEventListener('click', (event) => {
  if (event.target !== dialog) return;
  const { left, right } = dialog.getBoundingClientRect();
  if (event.clientX < left || event.clientX > right) dialog.close();
});
renderSaved();
