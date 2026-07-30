import Phaser from 'phaser';
import { formatCoins, formatDistance } from '../data/economy';
import { getStage } from '../data/stages';
import { getVehicle } from '../data/vehicles';
import { audioBus } from '../audio/AudioBus';

export interface ResultsData {
  distance: number;
  coins: number;
  reason: string;
  isRecord: boolean;
  vehicleId: string;
  stageId: string;
  flips: number;
}

export class ResultsScene extends Phaser.Scene {
  private results!: ResultsData;

  constructor() {
    super('Results');
  }

  init(data: ResultsData): void {
    this.results = data;
  }

  create(): void {
    const { width, height } = this.scale;
    const stage = getStage(this.results.stageId);
    const vehicle = getVehicle(this.results.vehicleId);

    this.add.rectangle(0, 0, width, height, 0x101810).setOrigin(0);
    this.add
      .text(width / 2, 60, 'RUN OVER', {
        fontFamily: 'Georgia, serif',
        fontSize: '46px',
        color: '#f0e6c8',
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, 120, this.results.reason, {
        fontFamily: 'Arial',
        fontSize: '22px',
        color: '#e08070',
      })
      .setOrigin(0.5);

    if (this.results.isRecord) {
      const record = this.add
        .text(width / 2, 160, 'NEW RECORD!', {
          fontFamily: 'Arial Black',
          fontSize: '28px',
          color: '#ffe066',
        })
        .setOrigin(0.5);
      this.tweens.add({
        targets: record,
        scale: 1.08,
        duration: 500,
        yoyo: true,
        repeat: -1,
      });
    }

    const lines = [
      `Distance: ${formatDistance(this.results.distance)}`,
      `Coins earned: ${formatCoins(this.results.coins)}`,
      `Flips: ${this.results.flips}`,
      `${vehicle.name} · ${stage.name}`,
    ];
    lines.forEach((line, i) => {
      this.add
        .text(width / 2, 210 + i * 38, line, {
          fontFamily: 'Arial',
          fontSize: '22px',
          color: '#ffffff',
        })
        .setOrigin(0.5);
    });

    this.btn(width / 2, height - 150, 'RETRY', () => {
      audioBus.playClick();
      this.scene.start('Race', {
        vehicleId: this.results.vehicleId,
        stageId: this.results.stageId,
      });
    });
    this.btn(width / 2 - 170, height - 80, 'GARAGE', () => {
      audioBus.playClick();
      this.scene.start('Garage');
    });
    this.btn(width / 2 + 170, height - 80, 'STAGES', () => {
      audioBus.playClick();
      this.scene.start('StageSelect');
    });
  }

  private btn(x: number, y: number, label: string, cb: () => void): void {
    this.add
      .text(x, y, label, {
        fontFamily: 'Arial Black',
        fontSize: '22px',
        color: '#1a2a1a',
        backgroundColor: '#f0e6c8',
        padding: { x: 22, y: 12 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', cb);
  }
}
