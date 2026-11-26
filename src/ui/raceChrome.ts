/** DOM race controls. Phaser hit-tests miss when the canvas is letterboxed. */

export interface RaceChrome {
  setMuted: (muted: boolean) => void;
  setPaused: (paused: boolean) => void;
  destroy: () => void;
}

export function mountRaceChrome(handlers: {
  onPause: () => void;
  onQuit: () => void;
  onMute: () => void;
  onResume: () => void;
  onRestart: () => void;
}): RaceChrome {
  const host = document.getElementById('game-container') ?? document.body;
  // Remove any stale controls from an interrupted scene restart.
  document.getElementById('hr-race-controls')?.remove();
  document.getElementById('hr-pause-sheet')?.remove();

  const bar = document.createElement('div');
  bar.id = 'hr-race-controls';
  bar.innerHTML =
    '<button type="button" data-act="mute">SFX</button>' +
    '<button type="button" data-act="pause">PAUSE</button>' +
    '<button type="button" data-act="quit">QUIT</button>';

  const sheet = document.createElement('div');
  sheet.id = 'hr-pause-sheet';
  sheet.hidden = true;
  sheet.innerHTML =
    '<div class="hr-pause-card">' +
    '<p>Paused</p>' +
    '<button type="button" data-act="resume">RESUME</button>' +
    '<button type="button" data-act="restart">RESTART</button>' +
    '<button type="button" data-act="quit">QUIT</button>' +
    '</div>';

  host.appendChild(bar);
  host.appendChild(sheet);

  const muteBtn = bar.querySelector<HTMLButtonElement>('[data-act="mute"]')!;

  const onClick = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
    const act = (e.currentTarget as HTMLElement).getAttribute('data-act');
    if (act === 'mute') handlers.onMute();
    else if (act === 'pause') handlers.onPause();
    else if (act === 'quit') handlers.onQuit();
    else if (act === 'resume') handlers.onResume();
    else if (act === 'restart') handlers.onRestart();
  };

  const buttons = [
    ...bar.querySelectorAll('button'),
    ...sheet.querySelectorAll('button'),
  ];
  buttons.forEach((btn) => {
    btn.addEventListener('pointerdown', onClick);
  });

  return {
    setMuted: (muted: boolean) => {
      muteBtn.textContent = muted ? 'MUTED' : 'SFX';
    },
    setPaused: (paused: boolean) => {
      sheet.hidden = !paused;
      const pauseBtn = bar.querySelector<HTMLButtonElement>('[data-act="pause"]');
      if (pauseBtn) pauseBtn.textContent = paused ? 'PAUSED' : 'PAUSE';
    },
    destroy: () => {
      buttons.forEach((btn) => btn.removeEventListener('pointerdown', onClick));
      bar.remove();
      sheet.remove();
    },
  };
}
