import './style.css';
import { NordicDashHD } from './game/NordicDemo';

const canvas = document.getElementById('app-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;
new NordicDashHD(canvas, uiRoot);
