const output = document.getElementById("output");
const searchBox = document.getElementById("searchBox");
const clearBtn = document.getElementById("clearBtn");

document.getElementById("scanBtn").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ["scanner.js"]
  });
});

// Clear output
clearBtn.addEventListener("click", () => {
  output.innerHTML = '<div class="no-data tiny">Click "Scan" to see what this site stores</div>';
});

// Listen for messages from scanner.js
chrome.runtime.onMessage.addListener((message) => {
  if (message.type !== "scanResult") return;

  const { cookies, localStorage, trackers, preferences, sessionStorage } = message.data;

  function createCategory(title, data, typeClass) {
    const container = document.createElement("div");
    container.className = "card";

    const header = document.createElement("div");
    header.className = "card-header";

    const titleEl = document.createElement("div");
    titleEl.className = "card-title";
    titleEl.innerHTML = `<span>${title}</span>`;

    // count
    const count = Array.isArray(data) ? data.length : Object.keys(data).length;
    const countEl = document.createElement("div");
    countEl.className = "count";
    countEl.textContent = count;
    titleEl.appendChild(countEl);

    // actions
    const actions = document.createElement("div");
    actions.className = "card-actions";
    const copyBtn = document.createElement("button");
    copyBtn.className = "small-btn";
    copyBtn.title = "Copy all";
    copyBtn.setAttribute('aria-label','Copy all items');
    copyBtn.innerHTML = '<img src="copy.svg" alt="Copy">';
    actions.appendChild(copyBtn);

    const chevron = document.createElement("button");
    chevron.className = "small-btn chev";
    chevron.setAttribute('aria-expanded', 'false');
    chevron.setAttribute('aria-label','Toggle expand');
    chevron.innerHTML = '<img src="arrow.svg" alt="open">';
    chevron.style.transformOrigin = 'center';
    actions.appendChild(chevron);

    header.appendChild(titleEl);
    header.appendChild(actions);

    const itemContainer = document.createElement("div");
    itemContainer.className = "items";
    // Start with items collapsed by default
    itemContainer.style.display = 'none';

    // Populate items
    const itemsArray = Array.isArray(data) ? data.map(d => ({ k: d, v: '' })) : Object.keys(data).map(k => ({ k, v: data[k] }));
    if (!itemsArray.length) {
      const empty = document.createElement("div");
      empty.className = "no-data";
      empty.textContent = "No items";
      itemContainer.appendChild(empty);
    }

    itemsArray.forEach(({ k, v }) => {
      const item = document.createElement("div");
      item.className = "item";
      if (typeClass) item.classList.add(typeClass);
      const left = document.createElement("div");
      left.style.display = 'flex';
      left.style.alignItems = 'center';
      const keySpan = document.createElement("div");
      keySpan.className = "key";
      keySpan.textContent = k;

      const valSpan = document.createElement("div");
      valSpan.style.flex = '1';
      valSpan.style.overflow = 'hidden';
      valSpan.style.textOverflow = 'ellipsis';
      valSpan.style.whiteSpace = 'nowrap';
      valSpan.textContent = v || '';
      left.appendChild(keySpan);
      left.appendChild(valSpan);

      const itemActions = document.createElement("div");
      itemActions.style.display = "flex";
      itemActions.style.gap = "6px";

      const copyItem = document.createElement("button");
      copyItem.className = "small-btn";
      copyItem.title = "Copy value";
      copyItem.setAttribute('aria-label','Copy item value');
      copyItem.innerHTML = '<img src="copy.svg" alt="Copy">';
      copyItem.addEventListener('click', async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(`${k}: ${v}`);
          showToast('Copied to clipboard');
        } catch (err) {
          console.warn('copy failed', err);
        }
      });

      itemActions.appendChild(copyItem);
      item.appendChild(left);
      item.appendChild(itemActions);

      itemContainer.appendChild(item);
    });

    // toggle - keep collapsed by default. Chev open class controls rotation.
    chevron.classList.remove('open');
    chevron.setAttribute('aria-expanded', 'false');
    header.addEventListener('click', (e) => {
      // if user clicked copy or other controls, copyBtn will stop propagation
      const open = itemContainer.style.display === 'grid';
      itemContainer.style.display = open ? 'none' : 'grid';
      chevron.classList.toggle('open', !open);
      chevron.setAttribute('aria-expanded', (!open).toString());
    });

    copyBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const blob = itemsArray.map(({ k, v }) => `${k}: ${v}`).join('\n');
      try {
        await navigator.clipboard.writeText(blob);
        showToast('Category copied');
      } catch (err) { console.warn('copy failed', err); }
    });

    container.appendChild(header);
    container.appendChild(itemContainer);
    return container;
  }

  // Clear previous output
  output.innerHTML = '';

  const cards = [];
  cards.push(createCategory('Cookies', cookies, 'type-tracker'));
  cards.push(createCategory('Local Storage', localStorage, 'type-safe'));
  cards.push(createCategory('Trackers', trackers, 'type-tracker'));
  cards.push(createCategory('Preferences', preferences, 'type-pref'));
  cards.push(createCategory('Session Storage', sessionStorage, 'type-safe'));

  const nonEmpty = cards.filter(c => {
    const countEl = c.querySelector('.count');
    return countEl && Number(countEl.textContent) > 0;
  });
  if (nonEmpty.length) {
    nonEmpty.forEach(c => output.appendChild(c));
  } else {
    output.innerHTML = '<div class="no-data">No storage items found on this site.</div>';
  }

  // Apply filter
  applyFilter(searchBox.value || '');
});

// Search/filter support
function applyFilter(query){
  query = (query || '').toLowerCase().trim();
  const cards = document.querySelectorAll('.card');
  cards.forEach(card => {
    const items = Array.from(card.querySelectorAll('.item'));
    if (!query) { card.style.display = 'block'; items.forEach(i => i.style.display = 'flex');
        // keep collapsed state unless user opened it
        const container = card.querySelector('.items');
        if (container) container.style.display = 'none';
        const chevron = card.querySelector('.chev');
        if (chevron) { chevron.classList.remove('open'); chevron.setAttribute('aria-expanded','false'); }
        return; }
    let any = false;
    items.forEach(i => {
      const text = (i.textContent || '').toLowerCase();
      const ok = text.includes(query);
      i.style.display = ok ? 'flex' : 'none';
      if (ok) any = true;
    });
    card.style.display = any ? 'block' : 'none';
    // expand card to show matching items
    const container = card.querySelector('.items');
    const chevron = card.querySelector('.chev');
    if (container) container.style.display = any ? 'grid' : 'none';
    if (chevron) chevron.classList.toggle('open', any);
    if (chevron) chevron.setAttribute('aria-expanded', any ? 'true' : 'false');
  });
}

let filterDebounce;
searchBox.addEventListener('input', (e) => {
  clearTimeout(filterDebounce);
  filterDebounce = setTimeout(() => applyFilter(e.target.value), 180);
});

// small toast for copy feedback
function showToast(text){
  const el = document.createElement('div');
  el.className = 'copy-toast';
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(()=>el.remove(), 1600);
}
