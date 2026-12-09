import { MenuScene as PreviousMenuScene } from './MenuStoreScene.js';
import { installLobbyDom } from '../ui/LobbyDomUi.js';
import {beginGarageLiftRise} from '../ui/LobbyGarageLiftTransition.js';
import { polishLobbyForPublish } from '../ui/LobbyPublishPolish.js';
import { CANONICAL_TRACK_IDS } from '../tracks/trackIdentity.js';
import {currentPlayerTrackKey} from '../tracks/trackSelectorRallyGroups.js';
import {IS_PROD_BUILD} from '../buildTarget.js';
import '../ui/floating-chrome.css';
import '../ui/lobby-tablet.css';
import '../ui/seasonPassBehavior.js';

const canonicalLobbyTrackKey=value=>{const key=String(value||'').trim();return !key||key==='track01'||key==='track1'?CANONICAL_TRACK_IDS.ATLANTICO:currentPlayerTrackKey(key,IS_PROD_BUILD);};

export class MenuScene extends PreviousMenuScene {
  _renderGlobalEventCard() {}

  _liveLobbyTrackKey() {
    let persisted = '';
    try { persisted = String(localStorage.getItem('tdr2:trackKey') || '').trim(); } catch {}
    const registered = String(this.registry?.get?.('selectedTrackKey') || '').trim();
    const live=canonicalLobbyTrackKey(persisted || registered || this.selectedTrackKey);
    try{if(persisted!==live)localStorage.setItem('tdr2:trackKey',live);}catch{}
    return live;
  }

  _syncLobbyTrackPreview() {
    const liveTrackKey = this._liveLobbyTrackKey();
    if (!liveTrackKey) return;
    if (this.selectedTrackKey !== liveTrackKey) {
      this.selectedTrackKey = liveTrackKey;
      try { this.registry?.set?.('selectedTrackKey', liveTrackKey); } catch {}
    }
    if (this._lobbyDomRoot?.isConnected && this._lobbyRenderedTrackKey !== liveTrackKey) {
      const lobbyRoot = installLobbyDom(this);
      polishLobbyForPublish(this, lobbyRoot);
      this._lobbyRenderedTrackKey = liveTrackKey;
    }
  }

  renderUI() {
    if (this._ui) {
      try { this.tweens?.killTweensOf?.(this._ui); } catch {}
      try { this._ui.destroy(true); } catch {}
      this._ui = null;
    }

    const { width, height } = this.scale;
    this._ui = this.add.container(0, 0);

    const bg = this.add.image(width / 2, height / 2, 'menu_bg').setOrigin(.5).setDepth(0);
    const sx = width / (bg.width || 1);
    const sy = height / (bg.height || 1);
    bg.setScale(Math.max(sx, sy));
    bg.setPosition(width / 2, height / 2);
    this._ui.add(bg);

    const liveTrackKey = this._liveLobbyTrackKey();
    if (liveTrackKey) {
      this.selectedTrackKey = liveTrackKey;
      try { this.registry?.set?.('selectedTrackKey', liveTrackKey); } catch {}
    }
    const lobbyRoot = installLobbyDom(this);
    polishLobbyForPublish(this, lobbyRoot);
    // Use the newly selected car and mastery before starting the ascent.
    beginGarageLiftRise(this,lobbyRoot);
    this._lobbyRenderedTrackKey = this.selectedTrackKey;
  }

  update(time, delta) {
    super.update?.(time, delta);
    this._syncLobbyTrackPreview();
    const modalOpen = Boolean(
      this._storeModal?.scene ||
      this._storeDomRoot?.isConnected ||
      this._lobbyInventoryModal?.scene ||
      this._gameModeModal?.scene ||
      this._eventRewardModal?.scene
    );
    this._lobbyDomRoot?.classList.toggle('tdr-lobby-dom--modal-open', modalOpen);
  }

}
