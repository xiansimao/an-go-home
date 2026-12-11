import type { Label, Node } from 'cc';
import { VOLUME_STEP } from '../platform/audio';
import type { AudioChannel, GameAudio } from '../platform/audio';
import { THEME } from './theme';
import { action, dialog, label } from './ui-kit';
import type { Action } from './ui-kit';

const { audio, size } = THEME;

export class AudioPanel {
  private readonly musicToggle: Action;
  private readonly effectsToggle: Action;
  private readonly overlay: Node;
  private readonly mute: Action;
  private readonly value: Record<AudioChannel, Label>;

  public constructor(root: Node, private readonly state: GameAudio) {
    const { overlay, panel } = dialog(root, 'Audio Settings', audio.width, audio.height);
    this.overlay = overlay;
    label(panel, 'Title', '声音设置', 0, audio.titleY, audio.titleWidth, audio.smallHeight, size.action);
    this.musicToggle = action(panel, 'Music enabled', '', -audio.channelToggleX, audio.channelToggleY, audio.channelToggleWidth,
      audio.smallHeight, true, () => {
        const enabled = !this.state.settings.musicEnabled;
        this.state.setMusicEnabled(enabled);
        if (enabled) this.state.interact();
        this.render();
      }, size.body);
    this.effectsToggle = action(panel, 'Effects enabled', '', audio.channelToggleX, audio.channelToggleY, audio.channelToggleWidth,
      audio.smallHeight, true, () => {
        this.state.setEffectsEnabled(!this.state.settings.effectsEnabled);
        this.render();
      }, size.body);
    this.value = {
      music: this.volumeControls(panel, 'music', '背景音乐', audio.musicY),
      effects: this.volumeControls(panel, 'effects', '音效', audio.effectsY),
    };
    this.mute = action(panel, 'Mute', '', -audio.actionOffset, audio.actionsY,
      audio.actionWidth, audio.smallHeight, false, () => this.toggleMute(), size.body);
    action(panel, 'Settings back', '返回', audio.actionOffset, audio.actionsY,
      audio.actionWidth, audio.smallHeight, true, () => this.show(false), size.body);
    this.overlay.active = false;
    this.render();
  }

  private volumeControls(panel: Node, channel: AudioChannel, name: string, y: number): Label {
    label(panel, channel + ' label', name, audio.labelX, y,
      audio.labelWidth, audio.smallHeight, size.body);
    const value = label(panel, channel + ' level', '', audio.percentX, y,
      audio.percentWidth, audio.smallHeight, size.body);
    const adjust = (step: number): void => {
      this.state.setVolume(channel, this.state.settings[channel] + step);
      if (channel === 'music' && step > 0) this.state.interact();
      this.render();
    };
    action(panel, channel + ' down', '−', audio.minusX, y,
      audio.smallHeight, audio.smallHeight, false, () => adjust(-VOLUME_STEP), size.action);
    action(panel, channel + ' up', '+', audio.plusX, y,
      audio.smallHeight, audio.smallHeight, false, () => adjust(VOLUME_STEP), size.action);
    return value;
  }

  public show(visible: boolean): void {
    this.overlay.active = visible;
    this.render();
  }

  private toggleMute(): void {
    const muted = !this.state.settings.muted;
    this.state.setMuted(muted);
    if (!muted) this.state.interact();
    this.render();
  }

  public render(): void {
    const { music, effects, muted, musicEnabled, effectsEnabled } = this.state.settings;
    this.musicToggle.text.string = musicEnabled ? '音乐 开' : '音乐 关';
    this.effectsToggle.text.string = effectsEnabled ? '音效 开' : '音效 关';
    this.mute.text.string = muted ? '取消静音' : '全局静音';
    this.value.music.string = Math.round(music * 100) + '%';
    this.value.effects.string = Math.round(effects * 100) + '%';
  }
}
