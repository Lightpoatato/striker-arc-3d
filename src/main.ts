import './styles/main.css';
import { GameEngine } from './game/engine';
import { HudController } from './ui/hud';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

let hud: HudController | null = null;
const engine = new GameEngine(canvas, (snap) => {
  hud?.update(snap);
});
hud = new HudController(uiRoot, engine);
