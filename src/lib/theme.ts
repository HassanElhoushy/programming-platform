/** مفتاح اختيار المظهر. الزائر الجديد يبدأ فاتحاً، والاختيار يتسجّل هنا. */
export const THEME_STORAGE_KEY = "elhoushy-theme";

export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(t==="dark"){document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark";}else{document.documentElement.classList.remove("dark");document.documentElement.style.colorScheme="light";}}catch(e){}})();`;
