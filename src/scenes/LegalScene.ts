import Phaser from 'phaser';
import { audioBus } from '../audio/AudioBus';
import { getUiLayout } from '../ui/layout';
import { Theme } from '../ui/theme';
import { addPill } from '../ui/widgets';
import {
  APP_NAME,
  APP_PACKAGE,
  APP_VERSION,
  ADMOB_PUBLISHER_ID,
  DATA_DELETION_URL,
  PRIVACY_POLICY_URL,
  SUPPORT_EMAIL,
} from '../data/appInfo';

type LegalPage = 'menu' | 'privacy' | 'terms' | 'about';

const PRIVACY_TEXT = [
  'Hills Riding stores game progress only on your device (coins, vehicles, settings, scores).',
  'We do not create online accounts or ask for your name or email in-game.',
  `Ads use Google AdMob (publisher ${ADMOB_PUBLISHER_ID}). Google may use the Android Advertising ID.`,
  'Reset or opt out of ads personalization in Android Settings → Google → Ads.',
  'Not directed primarily at children under 13. Not in the Play Families program.',
  `Delete local data: Reset Save, clear app storage, or uninstall. ${DATA_DELETION_URL}`,
  `Contact: ${SUPPORT_EMAIL}`,
  `Full policy: ${PRIVACY_POLICY_URL}`,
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
  `Ads: Google AdMob (${ADMOB_PUBLISHER_ID})`,
  `Support: ${SUPPORT_EMAIL}`,
  `Privacy: ${PRIVACY_POLICY_URL}`,
  `Data deletion: ${DATA_DELETION_URL}`,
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
    const ui = getUiLayout(this);
    const { width, height, font, compact } = ui;
    const left = ui.contentLeft;
    const right = ui.contentRight;
    const top = ui.contentTop;
    const bottom = ui.contentBottom;
    const headerH = compact ? 44 : 52;
    const footerH = Math.max(46, ui.touchMin * 0.72);
    const headerY = top + headerH / 2;
    const footerY = bottom - footerH / 2;

    this.add.rectangle(0, 0, width, height, Theme.ink).setOrigin(0);
    this.add.rectangle(0, top, width, headerH, Theme.panel).setOrigin(0);

    const title =
      this.page === 'privacy'
        ? 'PRIVACY POLICY'
        : this.page === 'terms'
          ? 'TERMS OF SERVICE'
          : this.page === 'about'
            ? 'ABOUT'
            : 'LEGAL & INFO';

    this.add
      .text((left + right) / 2, headerY, title, {
        fontFamily: Theme.fontDisplay,
        fontSize: `${font(compact ? 24 : 28)}px`,
        color: Theme.creamCss,
      })
      .setOrigin(0.5);

    if (this.page === 'menu') {
      this.drawMenu(ui);
    } else {
      this.drawDocument(ui);
    }

    addPill(this, left + 56, footerY, 'BACK', {
      tone: 'secondary',
      fontSize: font(15),
      onClick: () => {
        audioBus.playClick();
        if (this.page === 'menu') this.scene.start('Title');
        else {
          this.page = 'menu';
          this.scene.restart({ page: 'menu' });
        }
      },
    });
  }

  private drawMenu(ui: ReturnType<typeof getUiLayout>): void {
    const left = ui.contentLeft;
    const right = ui.contentRight;
    const top = ui.contentTop + 52;
    const bottom = ui.contentBottom - 64;
    const cx = (left + right) / 2;
    const items: { label: string; page: LegalPage }[] = [
      { label: 'PRIVACY POLICY', page: 'privacy' },
      { label: 'TERMS OF SERVICE', page: 'terms' },
      { label: 'ABOUT', page: 'about' },
    ];
    const span = Math.max(120, bottom - top);
    items.forEach((item, i) => {
      addPill(this, cx, top + span * (0.22 + i * 0.24), item.label, {
        tone: i === 0 ? 'primary' : 'secondary',
        fontSize: ui.font(16),
        minWidth: 240,
        onClick: () => {
          audioBus.playClick();
          this.scene.restart({ page: item.page });
        },
      });
    });
  }

  private drawDocument(ui: ReturnType<typeof getUiLayout>): void {
    const left = ui.contentLeft;
    const right = ui.contentRight;
    const top = ui.contentTop + 60;
    const bottom = ui.contentBottom - 64;
    const body =
      this.page === 'privacy'
        ? PRIVACY_TEXT
        : this.page === 'terms'
          ? TERMS_TEXT
          : ABOUT_TEXT;

    const viewW = right - left;
    const viewH = Math.max(80, bottom - top);
    const maskShape = this.add
      .rectangle(left + viewW / 2, top + viewH / 2, viewW, viewH, 0x000000)
      .setVisible(false);
    const mask = maskShape.createGeometryMask();

    const text = this.add
      .text(left, top, body, {
        fontFamily: 'Arial',
        fontSize: `${ui.font(16)}px`,
        color: '#e8f0e0',
        wordWrap: { width: viewW - 8 },
        lineSpacing: 6,
      })
      .setMask(mask);

    const minY = top - Math.max(0, text.height - viewH);
    this.input.on('wheel', (_p: unknown, _g: unknown, _x: number, dy: number) => {
      text.y = Phaser.Math.Clamp(text.y - dy * 0.4, minY, top);
    });

    let dragY = 0;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      dragY = p.y;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      const dy = p.y - dragY;
      dragY = p.y;
      text.y = Phaser.Math.Clamp(text.y + dy, minY, top);
    });
  }
}
