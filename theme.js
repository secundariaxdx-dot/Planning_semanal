// Se carga antes que nada (sin «defer»): aplica el tema para que no parpadee y
// evita que la app funcione metida dentro de otra web (clickjacking).
(function () {
  if (window.top !== window.self) {
    // Dentro de un marco ajeno: no se muestra nada, así nadie puede engañarte con clics.
    document.documentElement.style.display = 'none';
    try { window.top.location = window.self.location.href; } catch (e) { /* el navegador puede impedirlo */ }
    return;
  }
  try {
    var t = localStorage.getItem('planning-semanal:theme');
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  } catch (e) { /* sin almacenamiento */ }
})();
