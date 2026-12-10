// light / dark theme: the choice is saved in localStorage,
// on the first visit the operating system's setting is used (prefers-color-scheme)


export function getInitialTheme() {
    try {
        const saved = localStorage.getItem('theme');
        if (saved === 'light' || saved === 'dark') return saved;
    }
    catch {}   // storage blocked (private mode) -> fall back to the system setting
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}


// <html data-theme="dark"> switches every CSS variable at once (see index.css)
export function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('theme', theme); } catch {}
}