import Phaser from 'phaser';
import { BootScene } from '../scenes/BootScene';
import { PreloadScene } from '../scenes/PreloadScene';
import { TitleScene } from '../scenes/TitleScene';
import { GarageScene } from '../scenes/GarageScene';
import { StageSelectScene } from '../scenes/StageSelectScene';
import { RaceScene } from '../scenes/RaceScene';
import { ResultsScene } from '../scenes/ResultsScene';
import { LegalScene } from '../scenes/LegalScene';
import { CupSelectScene } from '../scenes/CupSelectScene';
import { TrophyScene } from '../scenes/TrophyScene';
import { resolveGameSize, DESIGN_WIDTH, DESIGN_HEIGHT } from '../ui/layout';

export const GAME_WIDTH = DESIGN_WIDTH;
export const GAME_HEIGHT = DESIGN_HEIGHT;

export function createGameConfig(): Phaser.Types.Core.GameConfig {
  const size = resolveGameSize();
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const deviceMemory =
    nav && typeof (nav as Navigator & { deviceMemory?: number }).deviceMemory === 'number'
      ? (nav as Navigator & { deviceMemory?: number }).deviceMemory!
      : 8;
  const lowMem = deviceMemory <= 4;

  return {
    type: Phaser.AUTO,
    parent: 'game-container',
    backgroundColor: '#1a3a2a',
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: size.width,
      height: size.height,
      expandParent: false,
      resizeInterval: 100,
    },
    physics: {
      default: 'matter',
      matter: {
        gravity: { x: 0, y: 1.0 },
        enableSleeping: false,
        positionIterations: lowMem ? 4 : 8,
        velocityIterations: lowMem ? 3 : 6,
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
      CupSelectScene,
      TrophyScene,
      RaceScene,
      ResultsScene,
      LegalScene,
    ],
    render: {
      antialias: !lowMem,
      powerPreference: lowMem ? 'low-power' : 'high-performance',
      roundPixels: lowMem,
    },
    autoFocus: true,
  };
}
