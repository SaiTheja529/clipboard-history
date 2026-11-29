const { visibleItems, timeAgo, keyAction, latestOnly } = window.viewModel;

const ROW_CHARS = 200;
const PREVIEW_CHARS = 20000;
const PIN_PATH = 'M5 1h6l-1 5 3 3v1H9l-1 5-1-5H3V9l3-3z';

const $ = (id) => document.getElementById(id);
const list = $('list');
const search = $('search');
const preview = $('preview');
const loadImage = latestOnly((id) => window.api.getImage(id));

let items = [];
let rows = [];
let filter = 'all';
let selected = 0;

function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text; // textContent is safe from HTML injection
  return el;
}

function pinMark() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-label', 'Pinned');
  svg.setAttribute('class', 'pin-mark');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', PIN_PATH);
  svg.append(path);
  return svg;
}

function row(item, index) {
  const li = element('li', 'row');
  li.dataset.index = index;
  li.setAttribute('role', 'option');

  if (item.type === 'image') {
    const thumb = element('img', 'thumb');
    thumb.alt = '';
    if (item.thumbUrl) thumb.src = item.thumbUrl;
    li.append(thumb);
  }

  const meta = element('div', 'meta');
  if (item.pinned) meta.append(pinMark());
  meta.append(timeAgo(item.time, Date.now()));
  const main = element('div', 'main');
  main.append(element('div', 'title', item.text.slice(0, ROW_CHARS)), meta);

  li.append(main, element('span', 'key', index < 9 ? `⌘${index + 1}` : ''));
  return li;
}

function showPreview(item) {
  preview.hidden = !item;
  if (!item) return;
  const isImage = item.type === 'image';

  if (isImage) {
    const img = element('img');
    img.alt = item.text;
    if (item.thumbUrl) img.src = item.thumbUrl; // shown until the full picture arrives
    $('view').replaceChildren(img);
    loadImage(item.id).then((url) => { if (url) img.src = url; });
  } else {
    $('view').replaceChildren(element('pre', '', item.text.slice(0, PREVIEW_CHARS)));
  }
  $('view').scrollTop = 0;

  $('fact-type').textContent = isImage ? item.text : 'Text';
  $('fact-size-name').textContent = isImage ? 'Size' : 'Length';
  $('fact-size').textContent = isImage
    ? `${item.width} × ${item.height} pixels`
    : `${item.text.length} characters`;
  $('fact-age').textContent = timeAgo(item.time, Date.now());
  $('pin').textContent = item.pinned ? 'Unpin' : 'Pin';
}

// Changes only the highlight, so a double-click lands on the same row.
function select(index) {
  selected = Math.max(0, Math.min(index, rows.length - 1));
  list.querySelectorAll('.row').forEach((li, i) => {
    li.classList.toggle('selected', i === selected);
    li.setAttribute('aria-selected', i === selected);
  });
  list.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
  showPreview(rows[selected]);
}

function render(index = 0) {
  rows = visibleItems(items, search.value, filter);
  if (rows.length) {
    list.replaceChildren(...rows.map(row));
  } else {
    list.replaceChildren(element('li', 'empty', search.value
      ? 'No matches. Try another word.'
      : 'Nothing here yet. Copy something and it will appear.'));
  }
  select(index);
}

function setFilter(name) {
  filter = name;
  for (const button of $('filters').children) {
    button.setAttribute('aria-pressed', button.dataset.filter === name);
  }
}

function copy(item = rows[selected]) {
  if (item) window.api.copyItem(item.id);
}

async function togglePin() {
  const item = rows[selected];
  if (!item) return;
  items = await window.api.togglePin(item.id);
  const moved = visibleItems(items, search.value, filter).findIndex((i) => i.id === item.id);
  render(moved < 0 ? selected : moved);
}

async function remove() {
  const item = rows[selected];
  if (!item) return;
  items = await window.api.deleteItem(item.id);
  render(selected);
}

async function refresh() {
  search.value = ''; // cleared first, so typing right after opening is kept
  setFilter('all');
  search.focus();
  items = await window.api.getHistory();
  render(0);
  list.scrollTop = 0;
}

const rowIndex = (e) => {
  const li = e.target.closest('.row');
  return li ? Number(li.dataset.index) : null;
};

// Clicking a row or button leaves the keyboard in the search box.
document.addEventListener('mousedown', (e) => {
  if (e.target.closest('.row, button')) e.preventDefault();
});

list.addEventListener('click', (e) => {
  const index = rowIndex(e);
  if (index !== null) select(index);
});
list.addEventListener('dblclick', (e) => {
  const index = rowIndex(e);
  if (index !== null) copy(rows[index]);
});

$('filters').addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  setFilter(button.dataset.filter);
  render(0);
});
$('copy').addEventListener('click', () => copy());
$('pin').addEventListener('click', togglePin);
$('delete').addEventListener('click', remove);

search.addEventListener('input', () => render(0));

document.addEventListener('keydown', (e) => {
  const action = keyAction(e);
  if (!action) {
    // Typing always goes to the search box.
    if (e.key.length === 1 && !e.metaKey && e.target !== search) search.focus();
    return;
  }
  e.preventDefault();
  if (action.type === 'move') select(selected + action.delta);
  else if (action.type === 'copy') copy();
  else if (action.type === 'pick') copy(rows[action.index]);
  else if (action.type === 'pin') togglePin();
  else if (action.type === 'delete') remove();
  else window.api.hide();
});

window.api.onRefresh(refresh);
refresh();
