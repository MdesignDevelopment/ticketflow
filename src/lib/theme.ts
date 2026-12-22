/** localStorage key that remembers the chosen theme ('light' | 'dark'). */
export const THEME_STORAGE_KEY = 'tf-theme'

/** Runs before paint (see app/layout.tsx) so a saved dark theme never flashes light. */
export const themeInitScript = `try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t==='dark'||t==='light')document.documentElement.setAttribute('data-theme',t)}catch(e){}`
