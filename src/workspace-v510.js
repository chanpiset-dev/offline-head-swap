'use strict';
(() => {
 const photos=document.getElementById('photosWorkspace'), illustrations=document.getElementById('illustrationsWorkspace');
 const pt=document.getElementById('photosTab'), it=document.getElementById('illustrationsTab');
 function show(){const art=location.hash==='#illustrations';photos.hidden=art;illustrations.hidden=!art;pt.removeAttribute('aria-current');it.removeAttribute('aria-current');(art?it:pt).setAttribute('aria-current','page');}
 window.addEventListener('hashchange',show);show();
})();
