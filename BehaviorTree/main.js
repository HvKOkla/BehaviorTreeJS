import { BehaviorTree, NodeRegistry, Blackboard } from './BehaviorTree.js';

const registry = new NodeRegistry();
const blackboard = new Blackboard();
const btnReplay = document.getElementById('btn-replay');

let currentTree = null;
let gameTime = 0;
let lastTime = 0;
let isRunning = false;

// --- Time Utils ---
function wait(seconds) {
    return new Promise(resolve => {
        const targetTime = gameTime + seconds;
        const check = () => {
            if (gameTime >= targetTime || !isRunning) resolve();
            else requestAnimationFrame(check);
        };
        check();
    });
}

// --- Register Conditions (Instant) ---
registry.registerCondition('hasKey', (ctx) => {
    return ctx.hasKey === true ? 'SUCCESS' : 'FAIL';
});

registry.registerCondition('canBreakDoor', (ctx) => {
    return ctx.canBreak === true ? 'SUCCESS' : 'FAIL';
});

// --- Register Actions (Take time) ---
registry.registerAction('openDoor', async () => {
    await wait(2);
    return 'SUCCESS';
});

registry.registerAction('breakDoor', async () => {
    await wait(2.5);
    return 'SUCCESS';
});

registry.registerAction('knockDoor', async () => {
    await wait(1);
    return 'SUCCESS';
});

// --- UI Helpers ---
function updateNodeUI(nodeName, status) {
    const cleanName = nodeName.replace(/[^a-zA-Z0-9]/g, '-');
    const el = document.getElementById(`node-${cleanName}`);
    if (el) {
        el.className = `node ${status}`;
        const pill = el.querySelector('.status-pill');
        if (pill) pill.innerText = status;
    }
}

function renderJSONToHTML(node, container, indent = 0) {
    const div = document.createElement('div');
    const cleanName = (node.actionName || node.conditionName || node.name).replace(/[^a-zA-Z0-9]/g, '-');
    
    div.id = `node-${cleanName}`;
    div.className = 'node';
    div.style.marginLeft = `${indent * 16}px`;
    
    div.innerHTML = `
        <div>
            <span class="node-type">${node.type}</span>
            <span class="node-title">${node.name}</span>
        </div>
        <span class="status-pill">IDLE</span>
    `;
    
    container.appendChild(div);

    if (node.children) {
        node.children.forEach(child => renderJSONToHTML(child, container, indent + 1));
    } else if (node.child) {
        renderJSONToHTML(node.child, container, indent + 1);
    }
}

// --- Game Loop ---
function gameLoop(now) {
    if (!isRunning) return;
    
    const dt = (now - lastTime) / 1000;
    lastTime = now;
    gameTime += dt;

    // On passe le blackboard comme contexte direct
    if (currentTree) {
        currentTree.update({ dt, time: gameTime, hasKey: blackboard.get('hasKey'), canBreak: blackboard.get('canBreak') }, null, updateNodeUI);
    }

    requestAnimationFrame(gameLoop);
}

// --- Run Demo ---
async function runDemo() {
    if (isRunning) return;
    
    isRunning = true;
    btnReplay.disabled = true;

    const container = document.getElementById('tree-ui');
    container.innerHTML = '';

    try {
        const response = await fetch('./test.json');
        const treeJSON = await response.json();
        
        renderJSONToHTML(treeJSON, container);

        currentTree = BehaviorTree.fromJSON(treeJSON, registry);
        
        // Reset variables
        blackboard.clear();
        
        // TEST 1: Has Key (Should open door)
        blackboard.set('hasKey', true);
        blackboard.set('canBreak', false);
        
        // TEST 2: No key, can break (Uncomment to test)
        // blackboard.set('hasKey', false);
        // blackboard.set('canBreak', true);
        
        // TEST 3: No key, cannot break (Uncomment to test)
        // blackboard.set('hasKey', false);
        // blackboard.set('canBreak', false);
        
        gameTime = 0;
        lastTime = performance.now();
        
        requestAnimationFrame(gameLoop);

        // Let it run for 8 seconds
        setTimeout(() => {
            isRunning = false;
            btnReplay.disabled = false;
        }, 8000);

    } catch (error) {
        console.error("Error loading demo:", error);
        isRunning = false;
        btnReplay.disabled = false;
    }
}

// Event listener
btnReplay.addEventListener('click', runDemo);

// Run on page load
window.onload = runDemo;