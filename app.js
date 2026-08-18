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
let targetNode = 'CLOSEST';
let startingFloor = 1;
let activeHazard = 'NONE';
let activeAlgorithm = 'DIJKSTRA';
let crowdLevel = 10; // percentage
let voiceEnabled = false;

let blockedEdges = new Set();
let blockedNodes = new Set();
let customWeights = {};
let simulationSteps = [];
let currentStepIdx = 0;
let isPlaying = false;
let playInterval = null;
let playSpeed = 1000;
let historyLog = [];

// DOM Elements
const srcSelect = document.getElementById('src-select');
const dstSelect = document.getElementById('dst-select');
const floorSelect = document.getElementById('floor-select');
const hazardSelect = document.getElementById('hazard-preset');
const algoSelect = document.getElementById('algorithm-select');
const crowdRange = document.getElementById('crowd-range');
const crowdVal = document.getElementById('crowd-val');
const edgeSelect = document.getElementById('edge-editor-select');
const edgeWeightSlider = document.getElementById('edge-weight-slider');
const edgeWeightVal = document.getElementById('edge-weight-val');
const speedRange = document.getElementById('speed-range');
const speedVal = document.getElementById('speed-val');
const btnSpeak = document.getElementById('btn-speak');

// Setup Dropdowns
nodesInfo.forEach(n => {
    const optSrc = new Option(`${n.id}: ${n.name}`, n.id);
    srcSelect.add(optSrc);
    if (n.id !== 'A') {
        const optDst = new Option(`${n.id}: ${n.name}`, n.id);
        dstSelect.add(optDst);
    }
});

initialEdges.forEach(edge => {
    const opt = new Option(`${edge.u} ➔ ${edge.v}`, `${edge.u}-${edge.v}`);
    edgeSelect.add(opt);
});

// Event Listeners
srcSelect.value = sourceNode;
dstSelect.value = targetNode;

srcSelect.addEventListener('change', (e) => { sourceNode = e.target.value; calculateRoute(); });
dstSelect.addEventListener('change', (e) => { targetNode = e.target.value; calculateRoute(); });
floorSelect.addEventListener('change', (e) => { startingFloor = parseInt(e.target.value); calculateRoute(); });
hazardSelect.addEventListener('change', (e) => { activeHazard = e.target.value; calculateRoute(); });
algoSelect.addEventListener('change', (e) => { activeAlgorithm = e.target.value; calculateRoute(); });

crowdRange.addEventListener('input', (e) => {
    crowdLevel = parseInt(e.target.value);
    crowdVal.textContent = crowdLevel <= 30 ? `Low (${crowdLevel}%)` : (crowdLevel <= 70 ? `Moderate (${crowdLevel}%)` : `High (${crowdLevel}%)`);
    calculateRoute();
});

speedRange.addEventListener('input', (e) => {
    playSpeed = parseInt(e.target.value);
    speedVal.textContent = `${(playSpeed / 1000).toFixed(1)}s`;
    if (isPlaying) { stopPlay(); startPlay(); }
});

btnSpeak.addEventListener('click', () => {
    voiceEnabled = !voiceEnabled;
    btnSpeak.textContent = voiceEnabled ? '🔊 Voice On' : '🔊 Voice Off';
    btnSpeak.className = voiceEnabled ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-secondary';
});

// Mock QR Scan Location (Suggestion 6)
function simulateQRCode() {
    const randomNode = nodesInfo[Math.floor(Math.random() * (nodesInfo.length - 3))].id; // avoid gates as start
    const randomFloor = Math.floor(Math.random() * 5) + 1;
    sourceNode = randomNode;
    startingFloor = randomFloor;
    srcSelect.value = randomNode;
    floorSelect.value = randomFloor;
    calculateRoute();
    speak(`Mock Location QR Code scanned: Starting at building ${randomNode}, Floor ${randomFloor}`);
}

// Speak function using Web Speech API (Suggestion 9)
function speak(text) {
    if (!voiceEnabled || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    window.speechSynthesis.speak(utterance);
}

// Calculate Heuristic Distance (For A* Heuristic - Suggestion 2)
function getHeuristic(nodeId, targetId) {
    if (targetId === 'CLOSEST') {
        const distToJ = getDistance(nodeId, 'J');
        const distToK = getDistance(nodeId, 'K');
        return Math.min(distToJ, distToK);
    }
    return getDistance(nodeId, targetId);
}

function getDistance(nodeId1, nodeId2) {
    const n1 = nodesInfo.find(n => n.id === nodeId1);
    const n2 = nodesInfo.find(n => n.id === nodeId2);
    // Euclidean distance in pixel coordinates divided by scale constant 50
    return parseFloat((Math.hypot(n1.x - n2.x, n1.y - n2.y) / 50).toFixed(1));
}

// Comprehensive route calculations
function runSolver(srcId, dstId) {
    const nodes = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];
    const INF = Infinity;

    const weights = {};
    nodes.forEach(u => {
        weights[u] = {};
        nodes.forEach(v => { weights[u][v] = 0; });
    });

    // Populate weights applying custom weights, hazards (Suggestion 7) and crowd density (Suggestion 3)
    initialEdges.forEach(edge => {
        const u = edge.u;
        const v = edge.v;
        const key = `${u}-${v}`;
        
        let w = customWeights[key] || edge.w;

        // Apply Crowd Density Bottlenecks
        if (crowdLevel > 30) {
            const uCapacity = nodesInfo.find(n => n.id === u).rooms || 0;
            const vCapacity = nodesInfo.find(n => n.id === v).rooms || 0;
            const densityFactor = Math.floor((uCapacity + vCapacity) * (crowdLevel / 100) * 0.1);
            w += densityFactor;
        }

        // Apply Hazard Preset modifiers
        if (activeHazard === 'EARTHQUAKE') {
            if (u === 'A' || v === 'A') w += 8; // VPE I constructed in 1993 gets structural damage weights
        } else if (activeHazard === 'FIRE') {
            // Corridor fire blocks building connections
            if (key === 'A-B' || key === 'B-E' || key === 'E-H') w += 10;
        }

        const isEdgeBlocked = blockedEdges.has(`${u}-${v}`) || 
                             blockedEdges.has(`${v}-${u}`) || 
                             blockedNodes.has(u) || 
                             blockedNodes.has(v);
        if (!isEdgeBlocked) {
            weights[u][v] = w;
            weights[v][u] = w;
        }
    });

    const gCost = {}; // actual cost to reach node
    const fCost = {}; // expected total cost (f = g + h) for A*
    const prev = {};
    const visited = new Set();
    const steps = [];

    nodes.forEach(n => {
        gCost[n] = INF;
        fCost[n] = INF;
        prev[n] = null;
    });

    let startPenalty = 0;
    if (startingFloor > 1) {
        startPenalty = (startingFloor - 1) * 2; // staircase delay
    }

    if (!blockedNodes.has(srcId)) {
        gCost[srcId] = startPenalty;
        fCost[srcId] = startPenalty + (activeAlgorithm === 'ASTAR' ? getHeuristic(srcId, dstId) : 0);
    }

    steps.push({
        selected: null,
        explanation: `Initializing Solver using ${activeAlgorithm}. Starting on Floor ${startingFloor} (Staircase travel delay cost added: +${startPenalty}).`,
        table: nodes.map(n => ({ node: n, cost: gCost[n] === INF ? -1 : gCost[n], prev: " " })),
        queue: [{ node: srcId, cost: fCost[srcId] }]
    });

    let finalDst = null;

    for (let count = 0; count < nodes.length; count++) {
        let u = null;
        let minVal = INF;

        // Queue list sorting
        const pq = nodes
            .filter(n => !visited.has(n) && gCost[n] !== INF)
            .map(n => ({ node: n, cost: activeAlgorithm === 'ASTAR' ? fCost[n] : gCost[n] }))
            .sort((a, b) => a.cost - b.cost);

        nodes.forEach(n => {
            const costCheck = activeAlgorithm === 'ASTAR' ? fCost[n] : gCost[n];
            if (!visited.has(n) && costCheck < minVal) {
                minVal = costCheck;
                u = n;
            }
        });

        if (u === null || gCost[u] === INF) break;

        visited.add(u);

        steps.push({
            selected: u,
            explanation: `Selected Node ${u} with minimum cost (${minVal.toFixed(1)}). Node is relaxed.`,
            table: nodes.map(n => ({
                node: n,
                cost: gCost[n] === INF ? -1 : gCost[n],
                prev: prev[n] ? prev[n] : " "
            })),
            queue: pq
        });

        if (dstId === 'CLOSEST') {
            if (u === 'J' || u === 'K') {
                finalDst = u;
                break;
            }
        } else if (u === dstId) {
            finalDst = u;
            break;
        }

        // Relax adjacent nodes
        nodes.forEach(v => {
            const w = weights[u][v];
            if (w > 0 && !visited.has(v)) {
                if (gCost[u] + w < gCost[v]) {
                    gCost[v] = gCost[u] + w;
                    const h = activeAlgorithm === 'ASTAR' ? getHeuristic(v, dstId) : 0;
                    fCost[v] = gCost[v] + h;
                    prev[v] = u;

                    steps.push({
                        selected: u,
                        relaxingEdge: { u, v },
                        explanation: `Inspecting path ${u} ➔ ${v}. Updated tentative cost to ${v}: ${gCost[v].toFixed(1)}${activeAlgorithm === 'ASTAR' ? ` (f = g + h: ${fCost[v].toFixed(1)})` : ''}.`,
                        table: nodes.map(n => ({
                            node: n,
                            cost: gCost[n] === INF ? -1 : gCost[n],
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
    
    if (targetValue && gCost[targetValue] !== INF) {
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
        totalCost: targetValue ? gCost[targetValue] : -1,
        finalDst: targetValue
    };
}

// Render Graph SVG
function renderGraph(activePath = [], activeNode = null, relaxingEdge = null) {
    const edgesGroup = document.getElementById('edges-group');
    const nodesGroup = document.getElementById('nodes-group');
    edgesGroup.innerHTML = '';
    nodesGroup.innerHTML = '';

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
        
        const key = `${edge.u}-${edge.v}`;
        const weightVal = customWeights[key] || edge.w;
        const isCustom = !!customWeights[key];
        
        text.setAttribute('class', `edge-weight ${isCustom ? 'custom-weight' : ''}`);
        text.textContent = weightVal;

        edgesGroup.appendChild(line);
        edgesGroup.appendChild(text);
    });

    nodesInfo.forEach(node => {
        const isSource = node.id === sourceNode;
        const isTarget = node.id === targetNode || (targetNode === 'CLOSEST' && (node.id === 'J' || node.id === 'K'));
        const isBlocked = blockedNodes.has(node.id);
        const isHighlighted = activeNode === node.id || activePath.includes(node.id);

        // Invisible touch target circle (for easy tapping on mobile)
        const touchCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        touchCircle.setAttribute('cx', node.x);
        touchCircle.setAttribute('cy', node.y);
        touchCircle.setAttribute('r', 28);
        touchCircle.setAttribute('fill', 'transparent');
        touchCircle.setAttribute('style', 'cursor: pointer;');
        touchCircle.onclick = (e) => {
            if (e.shiftKey) {
                toggleNodeBlockage(node.id);
            } else {
                handleNodeClick(node.id);
            }
        };

        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('cx', node.x);
        circle.setAttribute('cy', node.y);
        circle.setAttribute('r', 16);
        circle.setAttribute('class', `node-circle ${isSource ? 'source' : ''} ${isTarget ? 'target' : ''} ${isBlocked ? 'blocked' : ''} ${isHighlighted ? 'highlighted-path' : ''}`);
        circle.style.pointerEvents = 'none'; // let the touchCircle handle events

        const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
        title.textContent = `${node.name}\nClassrooms: ${node.rooms}\nYear: ${node.year}`;
        circle.appendChild(title);

        const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        text.setAttribute('x', node.x);
        text.setAttribute('y', node.y + 5);
        text.setAttribute('class', `node-label ${isSource ? 'source' : (isTarget ? 'target' : (isBlocked ? 'blocked' : ''))}`);
        text.textContent = node.id;

        nodesGroup.appendChild(touchCircle);
        nodesGroup.appendChild(circle);
        nodesGroup.appendChild(text);
    });
}

function handleNodeClick(nodeId) {
    targetNode = nodeId;
    dstSelect.value = nodeId;
    calculateRoute();
}

function toggleNodeBlockage(nodeId) {
    if (blockedNodes.has(nodeId)) { blockedNodes.delete(nodeId); }
    else { blockedNodes.add(nodeId); }
    calculateRoute();
}

function toggleEdgeBlockage(u, v) {
    const key = `${u}-${v}`;
    const rev = `${v}-${u}`;
    if (blockedEdges.has(key)) { blockedEdges.delete(key); blockedEdges.delete(rev); }
    else { blockedEdges.add(key); blockedEdges.add(rev); }
    calculateRoute();
}

function clearBlockages() {
    blockedEdges.clear();
    blockedNodes.clear();
    customWeights = {};
    calculateRoute();
}

function presetScenario(name) {
    clearBlockages();
    if (name === 'evac-court') { targetNode = 'H'; dstSelect.value = 'H'; }
    else if (name === 'evac-ground') { targetNode = 'I'; dstSelect.value = 'I'; }
    else if (name === 'blockage-main') { blockedNodes.add('J'); }
    else if (name === 'heavy-congestion') {
        customWeights['A-B'] = 12;
        customWeights['B-E'] = 10;
        customWeights['E-H'] = 8;
    }
    calculateRoute();
}

// Calculate and generate analytics report (Suggestion 10)
let computedPath = [];
let computedCost = -1;
let computedFinalDst = null;

function calculateRoute() {
    stopPlay();
    const result = runSolver(sourceNode, targetNode);
    simulationSteps = result.steps || [];
    computedPath = result.path || [];
    computedCost = result.totalCost;
    computedFinalDst = result.finalDst;
    currentStepIdx = simulationSteps.length - 1;
    updateSimulationUI(computedPath, computedCost);
    updateAnalytics();
    logHistoryEntry();
}

function updateAnalytics() {
    const ratingEl = document.getElementById('stat-efficiency');
    const bottlenecksEl = document.getElementById('stat-bottlenecks');
    const congestedEl = document.getElementById('stat-congested-edges');
    const textEl = document.getElementById('stat-summary-text');

    let congestedCount = 0;
    initialEdges.forEach(e => {
        const key = `${e.u}-${e.v}`;
        if (customWeights[key] && customWeights[key] > 5) congestedCount++;
    });

    const isPathBlocked = computedCost === -1;
    const rating = isPathBlocked ? 'Critical (0%)' : (computedCost < 10 ? 'Optimal (100%)' : 'Congested (65%)');
    
    ratingEl.textContent = rating;
    ratingEl.style.color = isPathBlocked ? 'var(--danger-color)' : (computedCost < 10 ? 'var(--success-color)' : 'var(--warning-color)');
    
    bottlenecksEl.textContent = blockedEdges.size / 2 + blockedNodes.size;
    congestedEl.textContent = congestedCount;

    if (isPathBlocked) {
        textEl.textContent = `CRITICAL ALERT: Target is unreachable from starting point ${sourceNode} due to blockages. Select alternative route paths.`;
    } else {
        textEl.textContent = `Evacuation clearance path is established via ${computedPath.join('➔')}. Clearance cost rating is ${computedCost.toFixed(1)}.`;
        speak(`Evacuation path calculated: ${computedPath.join(' to ')}.`);
    }
}

function updateSimulationUI(finalPath = [], finalCost = -1) {
    if (!simulationSteps.length) {
        renderGraph();
        return;
    }

    const step = simulationSteps[currentStepIdx];
    const isLastStep = currentStepIdx === simulationSteps.length - 1;

    const activePath = isLastStep ? finalPath : [];
    renderGraph(activePath, step.selected, step.relaxingEdge);

    document.getElementById('step-explanation').textContent = step.explanation;

    const tbody = document.getElementById('dijkstra-tbody');
    tbody.innerHTML = '';

    step.table.forEach(row => {
        const tr = document.createElement('tr');
        if (row.node === step.selected) tr.classList.add('active-node');
        
        const b = nodesInfo.find(n => n.id === row.node);
        tr.innerHTML = `<td><strong>${row.node}</strong> (${b.name})</td>
                        <td>${row.cost === -1 ? '∞' : row.cost.toFixed(1)}</td>
                        <td>${row.prev.trim() || '-'}</td>`;
        tbody.appendChild(tr);
    });

    const queueState = document.getElementById('queue-state');
    queueState.innerHTML = '';
    if (step.queue && step.queue.length) {
        step.queue.forEach(item => {
            const badge = document.createElement('span');
            badge.className = `queue-badge ${item.node === step.selected ? 'current' : ''}`;
            badge.textContent = `${item.node}: ${item.cost.toFixed(1)}`;
            queueState.appendChild(badge);
        });
    } else {
        queueState.innerHTML = '<span class="text-secondary" style="font-size:0.75rem">Queue Empty</span>';
    }

    document.getElementById('step-label').textContent = `Step ${currentStepIdx + 1} / ${simulationSteps.length}`;
    document.getElementById('path-result').textContent = finalPath.length ? finalPath.join(' ➔ ') : 'No Safe Route Available!';
    document.getElementById('cost-result').textContent = finalCost === -1 ? 'Blocked/Infinity' : finalCost.toFixed(1);

    document.getElementById('btn-prev').disabled = currentStepIdx === 0;
    document.getElementById('btn-next').disabled = isLastStep;
}

// JSON Config Export/Import (Suggestion 8)
function exportConfig() {
    const config = {
        blockedEdges: Array.from(blockedEdges),
        blockedNodes: Array.from(blockedNodes),
        customWeights,
        sourceNode,
        targetNode
    };
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(config));
    const dlAnchor = document.createElement('a');
    dlAnchor.setAttribute("href", dataStr);
    dlAnchor.setAttribute("download", "ehs_campus_config.json");
    document.body.appendChild(dlAnchor);
    dlAnchor.click();
    dlAnchor.remove();
}

function importConfig(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const config = JSON.parse(e.target.result);
            blockedEdges = new Set(config.blockedEdges || []);
            blockedNodes = new Set(config.blockedNodes || []);
            customWeights = config.customWeights || {};
            sourceNode = config.sourceNode || 'A';
            targetNode = config.targetNode || 'CLOSEST';
            srcSelect.value = sourceNode;
            dstSelect.value = targetNode;
            calculateRoute();
            speak("Campus configuration successfully imported.");
        } catch (err) {
            alert("Error parsing JSON config file.");
        }
    };
    reader.readAsText(file);
}

function logHistoryEntry() {
    const historyContainer = document.getElementById('history-log');
    if (historyLog.length === 0) historyContainer.innerHTML = '';

    const label = targetNode === 'CLOSEST' ? `Closest Exit (${computedFinalDst})` : targetNode;
    const entry = `Start: ${sourceNode} ➔ Target: ${label} | Cost: ${computedCost === -1 ? '∞' : computedCost.toFixed(1)} [Path: ${computedPath.join('➔') || 'Blocked'}]`;

    if (historyLog[0] !== entry) {
        historyLog.unshift(entry);
        if (historyLog.length > 5) historyLog.pop();

        historyContainer.innerHTML = '';
        historyLog.forEach(l => {
            const d = document.createElement('div');
            d.className = 'log-entry';
            d.innerHTML = `<span>${l}</span>`;
            historyContainer.appendChild(d);
        });
    }
}

// Stepper control mapping
document.getElementById('btn-prev').onclick = () => {
    if (currentStepIdx > 0) {
        currentStepIdx--;
        updateSimulationUI(currentStepIdx === simulationSteps.length - 1 ? computedPath : [], computedCost);
    }
};

document.getElementById('btn-next').onclick = () => {
    if (currentStepIdx < simulationSteps.length - 1) {
        currentStepIdx++;
        updateSimulationUI(currentStepIdx === simulationSteps.length - 1 ? computedPath : [], computedCost);
    }
};

document.getElementById('btn-play').onclick = () => { isPlaying ? stopPlay() : startPlay(); };

function startPlay() {
    isPlaying = true;
    document.getElementById('btn-play').textContent = 'Pause';
    document.getElementById('btn-play').classList.replace('btn-primary', 'btn-secondary');
    if (currentStepIdx === simulationSteps.length - 1) currentStepIdx = 0;

    playInterval = setInterval(() => {
        if (currentStepIdx < simulationSteps.length - 1) {
            currentStepIdx++;
            updateSimulationUI(currentStepIdx === simulationSteps.length - 1 ? computedPath : [], computedCost);
        } else {
            stopPlay();
        }
    }, playSpeed);
}

function stopPlay() {
    isPlaying = false;
    document.getElementById('btn-play').textContent = 'Play';
    document.getElementById('btn-play').classList.replace('btn-secondary', 'btn-primary');
    if (playInterval) { clearInterval(playInterval); playInterval = null; }
}

// Help Modal show
function toggleHelpModal() {
    const modal = document.getElementById('help-modal');
    modal.style.display = modal.style.display === 'none' ? 'flex' : 'none';
}

// Initial Trigger
calculateRoute();
toggleHelpModal(); // Display welcoming info popup on app features automatically
