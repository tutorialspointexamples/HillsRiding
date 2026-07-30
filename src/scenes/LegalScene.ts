import Phaser from 'phaser';
import { audioBus } from '../audio/AudioBus';
import {
  APP_NAME,
  APP_PACKAGE,
  APP_VERSION,
  PRIVACY_PATH,
  PRIVACY_POLICY_URL,
  SUPPORT_EMAIL,
  TERMS_PATH,
} from '../data/appInfo';

type LegalPage = 'menu' | 'privacy' | 'terms' | 'about';

const PRIVACY_TEXT = [
  'Hills Riding stores game progress only on your device (coins, vehicles, settings, scores).',
  'We do not create online accounts or ask for your name or email in-game.',
  'The free App shows ads via Google AdMob. Google and ad partners may use advertising IDs and similar technical data. See Google’s Privacy Policy.',
  'You can reset your advertising ID in Android settings. Uninstalling the App removes local saves on that device.',
  'Not directed primarily at children under 13. Parents should supervise younger players.',
  `Contact: ${SUPPORT_EMAIL}`,
  'Full policy: open Privacy Policy from this screen, or visit the public Play Store URL listed in About.',
].join('\n\n');

const TERMS_TEXT = [
  'By using Hills Riding you agree to these Terms.',
  'Personal, non-transferable license for entertainment use.',
  'Virtual coins and upgrades have no real-world cash value.',
  'The App is ad-supported (banners and full-screen ads).',
  'Original title — inspired by classic hill-climb racing; not affiliated with Fingersoft.',
  'Provided “as is” without warranties to the maximum extent permitted by law.',
  `Contact: ${SUPPORT_EMAIL}`,
].join('\n\n');

const ABOUT_TEXT = [
  `${APP_NAME} v${APP_VERSION}`,
  `Package: ${APP_PACKAGE}`,
  'Physics hill-climb racing for Android.',
  'Ads: Google AdMob',
  `Support: ${SUPPORT_EMAIL}`,
  `Privacy (Play Store): ${PRIVACY_POLICY_URL}`,
  'Thank you for playing!',
].join('\n\n');

export class LegalScene extends Phaser.Scene {
  private page: LegalPage = 'menu';

  constructor() {
    super('Legal');
  }

  init(data?: { page?: LegalPage }): void {
    this.page = data?.page ?? 'menu';
  }

  create(): void {
    const { width, height } = this.scale;
    this.add.rectangle(0, 0, width, height, 0x121c16).setOrigin(0);
    this.add.rectangle(0, 0, width, 64, 0x1f3328).setOrigin(0);

    const title =
      this.page === 'privacy'
        ? 'PRIVACY POLICY'
        : this.page === 'terms'
          ? 'TERMS OF SERVICE'
          : this.page === 'about'
            ? 'ABOUT'
            : 'LEGAL & INFO';

    this.add
      .text(width / 2, 32, title, {
        fontFamily: 'Georgia, serif',
        fontSize: '28px',
        color: '#f0e6c8',
      })
      .setOrigin(0.5);

    if (this.page === 'menu') {
      this.drawMenu(width, height);
    } else {
      this.drawDocument(width, height);
    }

    this.add
      .text(90, height - 36, 'BACK', {
        fontFamily: 'Arial Black',
        fontSize: '16px',
        color: '#1a2a1a',
        backgroundColor: '#f0e6c8',
        padding: { x: 16, y: 10 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        audioBus.playClick();
        if (this.page === 'menu') this.scene.start('Title');
        else {
          this.page = 'menu';
          this.scene.restart({ page: 'menu' });
        }
      });
  }

  private drawMenu(width: number, height: number): void {
    const items: { label: string; page: LegalPage }[] = [
      { label: 'PRIVACY POLICY', page: 'privacy' },
      { label: 'TERMS OF SERVICE', page: 'terms' },
      { label: 'ABOUT', page: 'about' },
    ];
    items.forEach((item, i) => {
      this.add
        .text(width / 2, height * 0.32 + i * 70, item.label, {
          fontFamily: 'Arial Black',
          fontSize: '22px',
          color: '#1a2a1a',
          backgroundColor: '#f0e6c8',
          padding: { x: 28, y: 12 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          audioBus.playClick();
          this.scene.restart({ page: item.page });
        });
    });

    this.add
      .text(
        width / 2,
        height * 0.72,
        'Host the full Privacy Policy online for Google Play.',
        {
          fontFamily: 'Arial',
          fontSize: '14px',
          color: '#9aaa90',
          align: 'center',
          wordWrap: { width: width - 80 },
        },
      )
      .setOrigin(0.5);

    // Open bundled HTML when available (browser / WebView)
    this.add
      .text(width / 2, height * 0.82, 'Open full Privacy HTML', {
        fontFamily: 'Arial',
        fontSize: '14px',
        color: '#7dffa0',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        audioBus.playClick();
        window.open(PRIVACY_PATH, '_blank');
      });

    this.add
      .text(width / 2, height * 0.88, 'Open full Terms HTML', {
        fontFamily: 'Arial',
        fontSize: '14px',
        color: '#7dffa0',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        audioBus.playClick();
        window.open(TERMS_PATH, '_blank');
      });
  }

  private drawDocument(width: number, height: number): void {
    const body =
      this.page === 'privacy'
        ? PRIVACY_TEXT
        : this.page === 'terms'
          ? TERMS_TEXT
          : ABOUT_TEXT;

    const maskShape = this.add
      .rectangle(width / 2, height / 2 + 10, width - 48, height - 140, 0x000000)
      .setVisible(false);
    const mask = maskShape.createGeometryMask();

    const text = this.add
      .text(40, 84, body, {
        fontFamily: 'Arial',
        fontSize: '16px',
        color: '#e8f0e0',
        wordWrap: { width: width - 80 },
        lineSpacing: 6,
      })
      .setMask(mask);

    this.input.on('wheel', (_p: unknown, _g: unknown, _x: number, dy: number) => {
      text.y -= dy * 0.4;
      text.y = Phaser.Math.Clamp(text.y, 84 - Math.max(0, text.height - (height - 160)), 84);
    });

    let dragY = 0;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      dragY = p.y;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      const dy = p.y - dragY;
      dragY = p.y;
      text.y += dy;
      text.y = Phaser.Math.Clamp(
        text.y,
        84 - Math.max(0, text.height - (height - 160)),
        84,
      );
    });
  }
}
