import { BlockInputEvents, Color, Graphics, Label, LabelOutline, LabelShadow, Layers, Node, Tween, UIOpacity, UITransform, Vec2, Vec3, tween } from 'cc';
import { THEME } from './theme';

export function color(hex: string, alpha = 255): Color {
  const value = new Color().fromHEX(hex);
  value.a = alpha;
  return value;
}

export function nodeAt(parent: Node, name: string, x: number, y: number, w: number, h: number): Node {
  const node = new Node(name);
  node.layer = Layers.Enum.UI_2D;
  node.addComponent(UITransform).setContentSize(w, h);
  parent.addChild(node);
  node.setPosition(x, y, 0);
  return node;
}

export function box(g: Graphics, x: number, y: number, w: number, h: number, radius: number,
                    fill: string, alpha = 255): void {
  g.fillColor = color(fill, alpha);
  g.roundRect(x, y, w, h, radius);
  g.fill();
}

export function readingPanel(parent: Node, name: string, y: number, width: number, height: number): void {
  const panel = nodeAt(parent, name, 0, y, width, height);
  box(panel.addComponent(Graphics), -width / 2, -height / 2, width, height, THEME.radius.button,
    THEME.color.card, THEME.reading.opacity);
}

export function label(parent: Node, name: string, text: string, x: number, y: number, width: number,
                      height: number, font: number, fill: string = THEME.color.ink,
                      align = Label.HorizontalAlign.CENTER): Label {
  const node = nodeAt(parent, name, x, y, width, height);
  const content = node.addComponent(Label);
  content.useSystemFont = true;
  content.overflow = Label.Overflow.SHRINK;
  content.horizontalAlign = align;
  content.verticalAlign = Label.VerticalAlign.CENTER;
  content.fontSize = font;
  content.lineHeight = height;
  content.color = color(fill);
  content.string = text;
  return content;
}

export function outlined(content: Label, width: number = THEME.wordmark.outline): Label {
  const edge = content.node.addComponent(LabelOutline);
  edge.color = color(THEME.wordmark.light);
  edge.width = width;
  return content;
}

export function printedTitle(content: Label): Label {
  content.isBold = true;
  const shadow = content.node.addComponent(LabelShadow);
  shadow.color = color(THEME.wordmark.shadow, 105);
  shadow.offset = new Vec2(1, -2);
  shadow.blur = 1;
  return outlined(content);
}

export interface Action {
  readonly node: Node;
  readonly text: Label;
  setEnabled(enabled: boolean): void;
  setIconState(on: boolean): void;
}

export function action(parent: Node, name: string, text: string, x: number, y: number,
                       width: number, height: number, primary: boolean, callback: () => void,
                       font: number = THEME.size.action,
                       icon?: { draw(g: Graphics, enabled: boolean): void; x: number; floating?: boolean }): Action {
  const node = nodeAt(parent, name, x, y, width, height);
  const visual = nodeAt(node, 'Button face', 0, 0, width, height);
  const opacity = visual.addComponent(UIOpacity);
  let enabled = true;
  const g = visual.addComponent(Graphics);
  if (!icon?.floating) {
    box(g, -width / 2, -height / 2 - 2, width, height, THEME.radius.button, THEME.color.shadow);
    box(g, -width / 2, -height / 2, width, height, THEME.radius.button,
      primary ? THEME.color.primary : THEME.color.secondary);
  }
  const iconArt = icon && nodeAt(visual, 'Icon', icon.x, 0, THEME.nav.diameter, THEME.nav.iconHeight).addComponent(Graphics);
  if (iconArt) icon?.draw(iconArt, true);
  const caption = label(visual, 'Caption', text, icon ? -icon.x * 0.56 : 0, 0,
    width - (icon ? THEME.nav.diameter : 14), height, font);

  const scale = (value: number): void => {
    Tween.stopAllByTarget(visual);
    tween(visual).to(THEME.motion.press, { scale: new Vec3(value, value, 1) }).start();
  };
  node.on(Node.EventType.TOUCH_START, () => { if (enabled) scale(THEME.motion.pressScale); });
  node.on(Node.EventType.TOUCH_CANCEL, () => { if (enabled) scale(1); });
  node.on(Node.EventType.TOUCH_END, () => { if (enabled) { scale(1); callback(); } });
  let lit = true;
  const setIconState = (value: boolean): void => {
    if (!iconArt || lit === value) return;
    lit = value;
    iconArt.clear();
    icon?.draw(iconArt, value);
    caption.color = color(value ? THEME.color.ink : THEME.color.muted);
  };
  return { node, text: caption, setIconState, setEnabled(value): void {
    if (enabled === value) return;
    enabled = value;
    opacity.opacity = value || icon ? 255 : THEME.motion.disabledOpacity;
    setIconState(value);
    if (!value) {
      Tween.stopAllByTarget(visual);
      visual.setScale(Vec3.ONE);
    }
  } };
}

export function dialog(root: Node, name: string, width: number, height: number): { overlay: Node; panel: Node } {
  const { screen, radius, layout, audio, forest, color: palette } = THEME;
  const w = screen.width + forest.bleed * 2;
  const h = screen.height + forest.bleed * 2;
  const overlay = nodeAt(root, name, 0, 0, w, h);
  const veil = nodeAt(overlay, 'Veil', 0, 0, w, h).addComponent(Graphics);
  veil.fillColor = color(palette.ink, audio.overlayOpacity);
  veil.rect(-w / 2, -h / 2, w, h);
  veil.fill();
  overlay.addComponent(BlockInputEvents);
  const panel = nodeAt(overlay, 'Panel', 0, 0, width, height);
  const back = panel.addComponent(Graphics);
  box(back, -width / 2, -height / 2 - layout.shadowOffset, width, height, radius.board, palette.shadow);
  box(back, -width / 2, -height / 2, width, height, radius.board, palette.card);
  overlay.active = false;
  return { overlay, panel };
}
