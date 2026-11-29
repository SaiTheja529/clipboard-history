const list = document.getElementById('list');
const search = document.getElementById('search');
let items = [];
let selected = 0;

function filtered() {
  const q = search.value.toLowerCase();
  return items
    .filter(i => i.text.toLowerCase().includes(q))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned)); // pinned first
}

function render() {
  const rows = filtered();
  list.replaceChildren();
  rows.forEach((item, idx) => {
    const li = document.createElement('li');
    if (idx === selected) li.classList.add('selected');

    const text = document.createElement('span');
    text.className = 'text';
    text.textContent = item.text.slice(0, 200); // textContent = safe from HTML injection

    const pin = document.createElement('button');
    pin.textContent = item.pinned ? '★' : '☆';
    pin.onclick = async (e) => {
      e.stopPropagation();
      items = await window.api.togglePin(item.id);
      render();
    };

    const del = document.createElement('button');
    del.textContent = '✕';
    del.onclick = async (e) => {
      e.stopPropagation();
      items = await window.api.deleteItem(item.id);
      render();
    };

    li.onclick = () => window.api.copyItem(item.id);
    li.append(text, pin, del);
    list.append(li);
  });
  list.children[selected]?.scrollIntoView({ block: 'nearest' });
}

async function refresh() {
  items = await window.api.getHistory();
  search.value = '';
  selected = 0;
  render();
  search.focus();
}

search.addEventListener('input', () => { selected = 0; render(); });

document.addEventListener('keydown', (e) => {
  const rows = filtered();
  if (e.key === 'ArrowDown') { selected = Math.min(selected + 1, rows.length - 1); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { selected = Math.max(selected - 1, 0); e.preventDefault(); }
  else if (e.key === 'Enter' && rows[selected]) { window.api.copyItem(rows[selected].id); return; }
  else if (e.key === 'Escape') { window.api.hide(); return; }
  else return;
  render();
});

window.api.onRefresh(refresh);
refresh();