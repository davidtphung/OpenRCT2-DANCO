// SPDX-License-Identifier: GPL-3.0-or-later
// Powered Land Tycoon: browser entry point.

import { render } from 'preact';
import { App } from './ui/app';
import './ui/styles.css';

const scale = Number(localStorage.getItem('plt.uiScale') ?? '1');
if (scale > 0) document.documentElement.style.setProperty('--ui', String(scale));
render(<App />, document.getElementById('app')!);
