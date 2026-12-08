
# BehaviorTreeJS

A lightweight, data-driven Behavior Tree implementation in vanilla JavaScript, designed for Game AI.

## Features
- **Data-driven:** Build trees from JSON configurations.
- **Node Registry:** Map string names to actions and conditions for easy serialization.
- **Per-agent Memory:** Each tree instance keeps its own state (useful for multiple enemies).
- **Core Nodes:** Sequence, Selector, Action, Condition, Wait, Inverter, Succeeder, Repeater, Cooldown.
- **Reactive & Non-Reactive:** Support for both execution models.
- **Interactive Demo:** Real-time visualization of tree execution.

## Getting Started

### Prerequisites
- Node.js (v18 or higher)
- Docker (optional, for containerized deployment)

### Installation

Clone the repository and navigate to the project folder:
```bash
git clone https://github.com/HvKOkla/BehaviorTreeJS.git
cd BehaviorTreeJS
```

### Run the Interactive Demo (Local)
```bash
npm install
npm start
```
Open `http://localhost:3000` to see the live visualization of the behavior tree.

### Run with Docker
If you prefer to run the demo in an isolated environment:
```bash
docker build -t behaviortree-js .
docker run -p 3000:3000 behaviortree-js
```
Then open `http://localhost:3000`.

## Usage Example

Here is a minimal example of how to define a behavior tree in JSON and run it.

```javascript
import { BehaviorTree, NodeRegistry } from './src/BehaviorTree.js';

// 1. Create a registry for your actions and conditions
const registry = new NodeRegistry();

// 2. Register logic
registry.registerCondition('hasKey', (ctx) => ctx.hasKey ? 'SUCCESS' : 'FAIL');
registry.registerAction('openDoor', () => 'SUCCESS');

// 3. Define the tree as JSON
const treeJSON = {
  name: "Root",
  type: "Sequence",
  children: [
    { name: "Check Key", type: "Condition", conditionName: "hasKey" },
    { name: "Unlock", type: "Action", actionName: "openDoor" }
  ]
};

// 4. Build and run
const tree = BehaviorTree.fromJSON(treeJSON, registry);
const status = tree.update({ hasKey: true, dt: 0.16 });

console.log(status); // 'SUCCESS'
```

## Project Structure
```text
BehaviorTree.js/
│
├── src/                  # Core library code
│   └── BehaviorTree.js
│
├── demo/                 # Interactive web demo
│   ├── index.html
│   ├── main.js
│   ├── style.css
│   ├── test.json
│   └── server.mjs
│
├── Dockerfile            # Container configuration
├── package.json
└── README.md
```

## License
MIT