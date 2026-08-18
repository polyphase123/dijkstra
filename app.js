const nodesInfo = [
    { id: 'A', name: 'VPE I', x: 100, y: 100, rooms: 35, year: 1993 },
    { id: 'B', name: 'VPE II & III', x: 300, y: 100, rooms: 22, year: 1994 },
    { id: 'C', name: 'VPE IV', x: 500, y: 200, rooms: 18, year: 2000 },
    { id: 'D', name: 'VPE V (Front)', x: 100, y: 300, rooms: 13, year: 2004 },
    { id: 'E', name: 'VPE Connector', x: 280, y: 220, rooms: 2, year: 1995 },
    { id: 'F', name: 'SCE I', x: 250, y: 40, rooms: 13, year: 2001 },
    { id: 'G', name: 'DECS-DPWH', x: 420, y: 380, rooms: 2, year: 1998 },
    { id: 'H', name: 'Covered Court', x: 300, y: 300, rooms: 0, year: 2005 },
    { id: 'I', name: 'Open Ground (Evac)', x: 260, y: 420, rooms: 0, year: 1977 },
    { id: 'J', name: 'Main Gate', x: 80, y: 420, rooms: 0, year: 1977 },
    { id: 'K', name: 'Back Gate', x: 480, y: 460, rooms: 0, year: 1977 }
];

const initialEdges = [
    { u: 'A', v: 'B', w: 3 }, { u: 'A', v: 'D', w: 5 }, { u: 'A', v: 'E', w: 2 }, { u: 'A', v: 'F', w: 4 },
    { u: 'B', v: 'C', w: 4 }, { u: 'B', v: 'E', w: 1 }, { u: 'B', v: 'H', w: 3 },
    { u: 'C', v: 'E', w: 2 }, { u: 'C', v: 'G', w: 3 }, { u: 'C', v: 'I', w: 5 },
    { u: 'D', v: 'I', w: 2 }, { u: 'D', v: 'J', w: 1 },
    { u: 'E', v: 'H', w: 2 },
    { u: 'F', v: 'G', w: 2 }, { u: 'F', v: 'K', w: 3 },
    { u: 'G', v: 'I', w: 1 }, { u: 'G', v: 'K', w: 2 },
    { u: 'H', v: 'I', w: 1 },
    { u: 'I', v: 'J', w: 3 }, { u: 'I', v: 'K', w: 4 }
];

let sourceNode = 'A';
let targetNode = 'CLOSEST'; // Can be 'CLOSEST' or specific node id
let blockedEdges = new Set();
let blockedNodes = new Set();
let customWeights = {}; // key: "u-v" or "v-u", value: int
let simulationSteps = [];
let currentStepIdx = 0;
let isPlaying = false;
let playInterval = null;
let playSpeed = 1000;
let historyLog = [];

// Initialize dropdowns
const srcSelect = document.getElementById('src-select');
const dstSelect = document.getElementById('dst-select');
const edgeSelect = document.getElementById('edge-editor-select');
const edgeWeightSlider = document.getElementById('edge-weight-slider');
const edgeWeightVal = document.getElementById('edge-weight-val');
const speedRange = document.getElementById('speed-range');
const speedVal = document.getElementById('speed-val');

nodesInfo.forEach(n => {
    const optSrc = new Option(`${n.id}: ${n.name}`, n.id);
    srcSelect.add(optSrc);
    if (n.id !== 'A') { // Exclude starting A as destination
        const optDst = new Option(`${n.id}: ${n.name}`, n.id);
        dstSelect.add(optDst);
    }
});

// Populate Edge Selector
initialEdges.forEach((edge, index) => {
    const opt = new Option(`${edge.u} ➔ ${edge.v} (Default: ${edge.w})`, `${edge.u}-${edge.v}`);
    edgeSelect.add(opt);
});

srcSelect.value = sourceNode;
dstSelect.value = targetNode;

// Speed Control
speedRange.addEventListener('input', (e) => {
    playSpeed = parseInt(e.target.value);
    speedVal.textContent = `${(playSpeed / 1000).toFixed(1)}s`;
    if (isPlaying) {
        stopPlay();
        startPlay();
    }
});

// Edge Weight Editor
edgeSelect.addEventListener('change', () => {
    const key = edgeSelect.value;
    const currentW = customWeights[key] || initialEdges.find(e => `${e.u}-${e.v}` === key || `${e.v}-${e.u}` === key).w;
    edgeWeightSlider.value = currentW;
    edgeWeightVal.textContent = currentW;
});

edgeWeightSlider.addEventListener('input', (e) => {
    const key = edgeSelect.value;
    const weight = parseInt(e.target.value);
    edgeWeightVal.textContent = weight;
    customWeights[key] = weight;
    // Mirror for undirected edge
    const parts = key.split('-');
    customWeights[`${parts[1]}-${parts[0]}`] = weight;
    calculateRoute();
});

srcSelect.addEventListener('change', (e) => {
    sourceNode = e.target.value;
    calculateRoute();
});
dstSelect.addEventListener('change', (e) => {
    targetNode = e.target.value;
    calculateRoute();
});

// Help Modal toggle
function toggleHelpModal() {
    const modal = document.getElementById('help-modal');
    modal.style.display = modal.style.display === 'none' ? 'flex' : 'none';
}

// Client-side Dijkstra Implementation with step logs and PQ values
function runDijkstra(srcId, dstId) {
    const nodes = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];
    const INF = Infinity;

    const weights = {};
    nodes.forEach(u => {
        weights[u] = {};
        nodes.forEach(v => {
            weights[u][v] = 0;
        });
    });

    initialEdges.forEach(edge => {
        const u = edge.u;
        const v = edge.v;
        const key = `${u}-${v}`;
        const w = customWeights[key] || edge.w;
        
        const isEdgeBlocked = blockedEdges.has(`${u}-${v}`) || 
                             blockedEdges.has(`${v}-${u}`) || 
                             blockedNodes.has(u) || 
                             blockedNodes.has(v);
        if (!isEdgeBlocked) {
            weights[u][v] = w;
            weights[v][u] = w;
        }
    });

    const dist = {};
    const prev = {};
    const visited = new Set();
    const steps = [];

    nodes.forEach(n => {
        dist[n] = INF;
        prev[n] = null;
    });

    if (!blockedNodes.has(srcId)) {
        dist[srcId] = 0;
    }

    // Step 0: Initialize
    steps.push({
        selected: null,
        explanation: `Initializing Dijkstra's Algorithm from Node ${srcId}. All distances set to infinity except Source Node.`,
        table: nodes.map(n => ({ node: n, cost: dist[n] === INF ? -1 : dist[n], prev: " " })),
        queue: [{ node: srcId, cost: 0 }]
    });

    let finalDst = null;

    for (let count = 0; count < nodes.length; count++) {
        // Find min distance unvisited node
        let u = null;
        let minDist = INF;
        
        // Prepare current Queue snapshot
        const pq = nodes
            .filter(n => !visited.has(n) && dist[n] !== INF)
            .map(n => ({ node: n, cost: dist[n] }))
            .sort((a, b) => a.cost - b.cost);

        nodes.forEach(n => {
            if (!visited.has(n) && dist[n] < minDist) {
                minDist = dist[n];
                u = n;
            }
        });

        if (u === null || dist[u] === INF) break;

        visited.add(u);

        // Record selection step
        steps.push({
            selected: u,
            explanation: `Selected Node ${u} with minimum unvisited cost (${dist[u]}). Node is now marked as visited.`,
            table: nodes.map(n => ({
                node: n,
                cost: dist[n] === INF ? -1 : dist[n],
                prev: prev[n] ? prev[n] : " "
            })),
            queue: pq
        });

        // Check target termination (either specific or closest gate)
        if (dstId === 'CLOSEST') {
            if (u === 'J' || u === 'K') {
                finalDst = u;
                break;
            }
        } else if (u === dstId) {
            finalDst = u;
            break;
        }

        // Relax edges
        nodes.forEach(v => {
            const w = weights[u][v];
            if (w > 0 && !visited.has(v)) {
                if (dist[u] + w < dist[v]) {
                    dist[v] = dist[u] + w;
                    prev[v] = u;
                    
                    steps.push({
                        selected: u,
                        relaxingEdge: { u, v },
                        explanation: `Relaxing connection ${u} ➔ ${v} (Weight: ${w}). New tentative cost to ${v} is ${dist[v]}.`,
                        table: nodes.map(n => ({
                            node: n,
                            cost: dist[n] === INF ? -1 : dist[n],
                            prev: prev[n] ? prev[n] : " "
                        })),
                        queue: pq
                    });
                }
            }
        });
    }

    const path = [];
    const targetValue = finalDst || (dstId === 'CLOSEST' ? null : dstId);
    
    if (targetValue && dist[targetValue] !== INF) {
        let curr = targetValue;
        while (curr !== null) {
            path.push(curr);
            curr = prev[curr];
        }
        path.reverse();
    }

    return {
        steps,
        path,
        totalCost: targetValue ? dist[targetValue] : -1,
        finalDst: targetValue
    };
}

// Render SVG Graph
function renderGraph(activePath = [], activeNode = null, relaxingEdge = null) {
    const edgesGroup = document.getElementById('edges-group');
    const nodesGroup = document.getElementById('nodes-group');
    edgesGroup.innerHTML = '';
    nodesGroup.innerHTML = '';

    // Draw Edges
    initialEdges.forEach(edge => {
        const uNode = nodesInfo.find(n => n.id === edge.u);
        const vNode = nodesInfo.find(n => n.id === edge.v);
        const isBlocked = blockedEdges.has(`${edge.u}-${edge.v}`) || 
                          blockedEdges.has(`${edge.v}-${edge.u}`) || 
                          blockedNodes.has(edge.u) || 
                          blockedNodes.has(edge.v);

        let isActive = false;
        for (let i = 0; i < activePath.length - 1; i++) {
            if ((activePath[i] === edge.u && activePath[i+1] === edge.v) ||
                (activePath[i] === edge.v && activePath[i+1] === edge.u)) {
                isActive = true;
                break;
            }
        }

        const isRelaxing = relaxingEdge && 
            ((relaxingEdge.u === edge.u && relaxingEdge.v === edge.v) || 
             (relaxingEdge.u === edge.v && relaxingEdge.v === edge.u));

        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', uNode.x);
        line.setAttribute('y1', uNode.y);
        line.setAttribute('x2', vNode.x);
        line.setAttribute('y2', vNode.y);
        line.setAttribute('class', `edge-line ${isBlocked ? 'blocked' : ''} ${isActive ? 'active-path' : ''} ${isRelaxing ? 'relaxing' : ''}`);
        line.onclick = () => toggleEdgeBlockage(edge.u, edge.v);

        const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        text.setAttribute('x', (uNode.x + vNode.x) / 2);
        text.setAttribute('y', (uNode.y + vNode.y) / 2 - 5);
        
        // Show if weight is custom (congestion)
        const key = `${edge.u}-${edge.v}`;
        const weightVal = customWeights[key] || edge.w;
        const isCustom = !!customWeights[key];
        
        text.setAttribute('class', `edge-weight ${isCustom ? 'custom-weight' : ''}`);
        text.textContent = isCustom ? `⚠️ ${weightVal}` : weightVal;

        edgesGroup.appendChild(line);
        edgesGroup.appendChild(text);
    });

    // Draw Nodes
    nodesInfo.forEach(node => {
        const isSource = node.id === sourceNode;
        const isTarget = node.id === targetNode || (targetNode === 'CLOSEST' && (node.id === 'J' || node.id === 'K'));
        const isBlocked = blockedNodes.has(node.id);
        const isHighlighted = activeNode === node.id || activePath.includes(node.id);

        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('cx', node.x);
        circle.setAttribute('cy', node.y);
        circle.setAttribute('r', 16);
        circle.setAttribute('class', `node-circle ${isSource ? 'source' : ''} ${isTarget ? 'target' : ''} ${isBlocked ? 'blocked' : ''} ${isHighlighted ? 'highlighted-path' : ''}`);
        circle.onclick = () => handleNodeClick(node.id);

        // Title tooltip showing capacity stats
        const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
        title.textContent = `${node.name}\nClassrooms: ${node.rooms}\nBuilt: ${node.year}`;
        circle.appendChild(title);

        const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        text.setAttribute('x', node.x);
        text.setAttribute('y', node.y + 5);
        text.setAttribute('class', `node-label ${isSource ? 'source' : (isTarget ? 'target' : (isBlocked ? 'blocked' : ''))}`);
        text.textContent = node.id;

        nodesGroup.appendChild(circle);
        nodesGroup.appendChild(text);
    });
}

function handleNodeClick(nodeId) {
    if (sourceNode === nodeId) {
        toggleNodeBlockage(nodeId);
    } else {
        targetNode = nodeId;
        dstSelect.value = nodeId;
        calculateRoute();
    }
}

function toggleNodeBlockage(nodeId) {
    if (blockedNodes.has(nodeId)) {
        blockedNodes.delete(nodeId);
    } else {
        blockedNodes.add(nodeId);
    }
    calculateRoute();
}

function toggleEdgeBlockage(u, v) {
    const key = `${u}-${v}`;
    const reverseKey = `${v}-${u}`;
    if (blockedEdges.has(key)) {
        blockedEdges.delete(key);
        blockedEdges.delete(reverseKey);
    } else {
        blockedEdges.add(key);
        blockedEdges.add(reverseKey);
    }
    calculateRoute();
}

function clearBlockages() {
    blockedEdges.clear();
    blockedNodes.clear();
    customWeights = {};
    edgeWeightSlider.value = 1;
    edgeWeightVal.textContent = 1;
    calculateRoute();
}

function presetScenario(name) {
    clearBlockages();
    if (name === 'evac-court') {
        targetNode = 'H';
        dstSelect.value = 'H';
    } else if (name === 'evac-ground') {
        targetNode = 'I';
        dstSelect.value = 'I';
    } else if (name === 'blockage-main') {
        blockedNodes.add('J');
    } else if (name === 'heavy-congestion') {
        // Add custom congestion weights along primary pathways
        customWeights['A-B'] = 15;
        customWeights['B-E'] = 12;
        customWeights['E-H'] = 10;
        customWeights['H-I'] = 8;
        // Select an edge in editor to reflect
        edgeSelect.value = 'A-B';
        edgeWeightSlider.value = 15;
        edgeWeightVal.textContent = 15;
    }
    calculateRoute();
}

// Calculate route client-side directly
let computedPath = [];
let computedCost = -1;
let computedFinalDst = null;

function calculateRoute() {
    stopPlay();
    const result = runDijkstra(sourceNode, targetNode);
    simulationSteps = result.steps || [];
    computedPath = result.path || [];
    computedCost = result.totalCost;
    computedFinalDst = result.finalDst;
    currentStepIdx = simulationSteps.length - 1;
    updateSimulationUI(computedPath, computedCost);
    logHistoryEntry();
}

function updateSimulationUI(finalPath = [], finalCost = -1) {
    if (!simulationSteps.length) {
        renderGraph();
        document.getElementById('dijkstra-tbody').innerHTML = '<tr><td colspan="3" style="text-align:center">No Steps to Visualize</td></tr>';
        document.getElementById('path-result').textContent = 'No Safe Route Available!';
        document.getElementById('cost-result').textContent = '-';
        document.getElementById('step-label').textContent = 'Step 0 / 0';
        return;
    }

    const step = simulationSteps[currentStepIdx];
    const isLastStep = currentStepIdx === simulationSteps.length - 1;

    // Highlights relaxing edge or final path
    const activePath = isLastStep ? finalPath : [];
    renderGraph(activePath, step.selected, step.relaxingEdge);

    // Update explanation banner
    document.getElementById('step-explanation').textContent = step.explanation;

    // Update table
    const tbody = document.getElementById('dijkstra-tbody');
    tbody.innerHTML = '';

    step.table.forEach(row => {
        const tr = document.createElement('tr');
        if (row.node === step.selected) {
            tr.classList.add('active-node');
        }

        const building = nodesInfo.find(n => n.id === row.node);
        const nameCell = `<td><strong>${row.node}</strong> (${building.name})</td>`;
        const costCell = `<td>${row.cost === -1 ? '∞' : row.cost}</td>`;
        const prevCell = `<td>${row.prev.trim() || '-'}</td>`;

        tr.innerHTML = nameCell + costCell + prevCell;
        tbody.appendChild(tr);
    });

    // Render Priority Queue Status
    const queueState = document.getElementById('queue-state');
    queueState.innerHTML = '';
    if (step.queue && step.queue.length) {
        step.queue.forEach(item => {
            const badge = document.createElement('span');
            badge.className = `queue-badge ${item.node === step.selected ? 'current' : ''}`;
            badge.textContent = `${item.node}: ${item.cost}`;
            queueState.appendChild(badge);
        });
    } else {
        queueState.innerHTML = '<span class="text-secondary" style="font-size:0.75rem">Queue Empty</span>';
    }

    document.getElementById('step-label').textContent = `Step ${currentStepIdx + 1} / ${simulationSteps.length}`;
    
    // Update summary values
    let targetLabelText = targetNode;
    if (targetNode === 'CLOSEST') {
        targetLabelText = computedFinalDst ? `Closest Exit (${computedFinalDst})` : 'Closest Exit';
    }
    document.getElementById('path-result').textContent = finalPath.length ? finalPath.join(' ➔ ') : `No Safe Route to ${targetLabelText}!`;
    document.getElementById('cost-result').textContent = finalCost === -1 ? 'Blocked/Infinity' : finalCost;

    document.getElementById('btn-prev').disabled = currentStepIdx === 0;
    document.getElementById('btn-next').disabled = isLastStep;
}

// Log history of routing runs
function logHistoryEntry() {
    const historyContainer = document.getElementById('history-log');
    if (historyLog.length === 0) {
        historyContainer.innerHTML = '';
    }

    let targetLabel = targetNode;
    if (targetNode === 'CLOSEST' && computedFinalDst) {
        targetLabel = `Closest Exit (${computedFinalDst})`;
    }

    const routeStr = computedPath.length ? computedPath.join('➔') : 'Blocked';
    const entryText = `Start: ${sourceNode} ➔ End: ${targetLabel} | Cost: ${computedCost === -1 ? '∞' : computedCost} [${routeStr}]`;

    // Only store unique consecutive runs to avoid duplicates
    if (historyLog[0] !== entryText) {
        historyLog.unshift(entryText);
        if (historyLog.length > 5) historyLog.pop();

        historyContainer.innerHTML = '';
        historyLog.forEach(log => {
            const div = document.createElement('div');
            div.className = 'log-entry';
            div.innerHTML = `<span>${log}</span>`;
            historyContainer.appendChild(div);
        });
    }
}

document.getElementById('btn-prev').onclick = () => {
    if (currentStepIdx > 0) {
        currentStepIdx--;
        const finalPath = isFinalRouteReady() ? computedPath : [];
        updateSimulationUI(finalPath, computedCost);
    }
};

document.getElementById('btn-next').onclick = () => {
    if (currentStepIdx < simulationSteps.length - 1) {
        currentStepIdx++;
        const finalPath = isFinalRouteReady() ? computedPath : [];
        updateSimulationUI(finalPath, computedCost);
    }
};

document.getElementById('btn-play').onclick = () => {
    if (isPlaying) {
        stopPlay();
    } else {
        startPlay();
    }
};

function isFinalRouteReady() {
    return simulationSteps[simulationSteps.length - 1].selected === computedFinalDst;
}

function startPlay() {
    isPlaying = true;
    document.getElementById('btn-play').textContent = 'Pause';
    document.getElementById('btn-play').classList.replace('btn-primary', 'btn-secondary');

    if (currentStepIdx === simulationSteps.length - 1) {
        currentStepIdx = 0;
    }

    playInterval = setInterval(() => {
        if (currentStepIdx < simulationSteps.length - 1) {
            currentStepIdx++;
            const finalPath = isFinalRouteReady() ? computedPath : [];
            updateSimulationUI(finalPath, computedCost);
        } else {
            stopPlay();
        }
    }, playSpeed);
}

function stopPlay() {
    isPlaying = false;
    document.getElementById('btn-play').textContent = 'Play';
    document.getElementById('btn-play').classList.replace('btn-secondary', 'btn-primary');
    if (playInterval) {
        clearInterval(playInterval);
        playInterval = null;
    }
}

// Initial calculation
calculateRoute();
