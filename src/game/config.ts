import Phaser from 'phaser';
import { BootScene } from '../scenes/BootScene';
import { PreloadScene } from '../scenes/PreloadScene';
import { TitleScene } from '../scenes/TitleScene';
import { GarageScene } from '../scenes/GarageScene';
import { StageSelectScene } from '../scenes/StageSelectScene';
import { RaceScene } from '../scenes/RaceScene';
import { ResultsScene } from '../scenes/ResultsScene';
import { LegalScene } from '../scenes/LegalScene';

export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;

export function createGameConfig(): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent: 'game-container',
    backgroundColor: '#1a3a2a',
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: GAME_WIDTH,
      height: GAME_HEIGHT,
    },
    physics: {
      default: 'matter',
      matter: {
        gravity: { x: 0, y: 1.0 },
        enableSleeping: false,
        positionIterations: 8,
        velocityIterations: 6,
      },
    },
    input: {
      activePointers: 5,
    },
    scene: [
      BootScene,
      PreloadScene,
      TitleScene,
      GarageScene,
      StageSelectScene,
      RaceScene,
      ResultsScene,
      LegalScene,
    ],
    render: {
      antialias: true,
      powerPreference: 'high-performance',
    },
  };
}
