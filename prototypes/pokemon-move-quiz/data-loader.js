(function () {
  'use strict';

  async function loadJson(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`Could not load ${path}: ${response.status}`);
    return response.json();
  }

  function loadOfflineData() {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'data/offline-data.js';
      script.addEventListener('load', () => resolve(globalThis.PokeQuizOfflineData), { once: true });
      script.addEventListener('error', () => reject(new Error(`Could not load ${script.src}`)), { once: true });
      document.head.append(script);
    });
  }

  async function start() {
    try {
      if (location.protocol === 'file:') {
        const { quiz, names } = await loadOfflineData();
        startPokemonQuiz(quiz, names);
      } else {
        const [quiz, names] = await Promise.all([
          loadJson('data/pokemon-data.json'),
          loadJson('data/pokemon-names.json'),
        ]);
        startPokemonQuiz(quiz, names);
      }
      document.getElementById('game-layout').hidden = false;
    } catch (error) {
      document.getElementById('startup-error').hidden = false;
      console.error(error);
    }
  }

  void start();
})();
