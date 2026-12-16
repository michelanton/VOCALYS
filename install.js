// Installation PWA : la décision finale appartient au navigateur et à l'utilisateur.
(() => {
  const button = document.getElementById('installApp');
  const help = document.getElementById('installHelp');
  const standalone = matchMedia('(display-mode: standalone)');
  let promptEvent = null;
  let installed = false;
  function update() {
    button.hidden = installed || standalone.matches || navigator.standalone === true;
    if (button.hidden) { help.hidden = true; button.setAttribute('aria-expanded','false'); }
  }
  function explain(message) {
    help.textContent = message;
    help.hidden = false;
    button.setAttribute('aria-expanded','true');
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
    update();
  });
  window.addEventListener('appinstalled', () => {
    installed = true; promptEvent = null; update();
  });
  standalone.addEventListener?.('change', update);
  button.addEventListener('click', async () => {
    if (promptEvent) {
      const event = promptEvent;
      promptEvent = null;
      try {
        await event.prompt();
        const choice = await event.userChoice;
        if (choice.outcome === 'accepted') explain('Installation acceptée. Retrouvez Vocalys dans vos applications.');
        else explain('Installation annulée. Vous pouvez réessayer depuis le menu du navigateur.');
      } catch { explain('Utilisez le menu du navigateur pour installer Vocalys.'); }
      return;
    }
    if (!help.hidden) { help.hidden = true; button.setAttribute('aria-expanded','false'); return; }
    const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (!isSecureContext) explain('Ouvrez Vocalys via son adresse HTTPS pour pouvoir l’installer.');
    else if (ios) explain('Dans Safari, touchez Partager (le carré avec une flèche vers le haut), puis Sur l’écran d’accueil et Ajouter. Activez Ouvrir comme app web si proposé.');
    else if (/Android/i.test(navigator.userAgent)) explain('Dans Chrome, ouvrez le menu ⋮, puis Installer l’application ou Ajouter à l’écran d’accueil.');
    else explain('Dans Chrome ou Edge, utilisez l’icône d’installation dans la barre d’adresse ou le menu du navigateur. Si elle est absente, vérifiez que la page est chargée ou que Vocalys n’est pas déjà installé.');
  });
  update();
})();
