(() => {
  const STORAGE_KEY = 'demo-site-theme';
  const THEME_GROUPS = [
    {
      label: 'Core',
      options: [
        { id: 'system', label: 'Follow system' },
        { id: 'dark', label: 'Vault dark · default' },
        { id: 'light', label: 'Vault light' },
      ],
    },
    {
      label: 'Dark strands',
      options: [
        { id: 'ukiyoe', label: 'Ukiyo-e · indigo nightfall' },
        { id: 'kente', label: 'Kente · black cloth and gold' },
        { id: 'marrakech', label: 'Marrakech · Majorelle blue' },
        { id: 'isfahan', label: 'Isfahan · turquoise tilework' },
        { id: 'byzantium', label: 'Byzantium · porphyry and mosaic' },
        { id: 'nile', label: 'Nile · lapis and beaten gold' },
        { id: 'aurora', label: 'Aurora · polar night' },
        { id: 'cyberdeck', label: 'Cyberdeck · phosphor green' },
        { id: 'ironforge', label: 'Ironforge · basalt and lava' },
        { id: 'nebula', label: 'Nebula · dust and ion teal' },
        { id: 'vaporwave', label: 'Vaporwave · mall neon' },
        { id: 'voidsong', label: 'Voidsong · eldritch violet' },
      ],
    },
    {
      label: 'Light strands',
      options: [
        { id: 'sakura', label: 'Sakura · washi and late plum' },
        { id: 'azulejo', label: 'Azulejo · whitewash and cobalt' },
        { id: 'talavera', label: 'Talavera · clay and marigold' },
        { id: 'aegean', label: 'Aegean · lime-wash and deep blue' },
        { id: 'solarpunk', label: 'Solarpunk · living walls and brass' },
        { id: 'lothlorien', label: 'Lothlórien · mallorn gold' },
        { id: 'spice', label: 'Spice · desert glare' },
      ],
    },
  ];

  const LIGHT_THEMES = new Set([
    'light',
    'sakura',
    'azulejo',
    'talavera',
    'marigold',
    'aegean',
    'sapmi',
    'ndebele',
    'porcelain',
    'cochineal',
    'solarpunk',
    'lothlorien',
    'spice',
  ]);

  function applyTheme(themeId) {
    const root = document.documentElement;
    if (!themeId || themeId === 'system') {
      root.removeAttribute('data-theme');
      root.style.colorScheme = '';
    } else {
      root.setAttribute('data-theme', themeId);
      root.style.colorScheme = LIGHT_THEMES.has(themeId) ? 'light' : 'dark';
    }
  }

  function initialTheme() {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) return saved;
    } catch {
      // Ignore storage restrictions on file:// or private mode
    }
    return (
      document.documentElement.getAttribute('data-default-theme') ||
      document.documentElement.getAttribute('data-theme') ||
      'dark'
    );
  }

  const active = initialTheme();
  applyTheme(active);

  function bindSwitcher() {
    const select = document.getElementById('demo-theme-select');
    if (!select) return;

    if (select.options.length === 0) {
      for (const group of THEME_GROUPS) {
        const optgroup = document.createElement('optgroup');
        optgroup.label = group.label;
        for (const opt of group.options) {
          const el = document.createElement('option');
          el.value = opt.id;
          el.textContent = opt.label;
          optgroup.appendChild(el);
        }
        select.appendChild(optgroup);
      }
    }

    select.value = active;
    select.addEventListener('change', () => {
      const next = select.value;
      applyTheme(next);
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindSwitcher, { once: true });
  } else {
    bindSwitcher();
  }
})();
