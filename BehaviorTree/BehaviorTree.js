
export const Status = Object.freeze({
    SUCCESS: 'SUCCESS',
    FAIL: 'FAIL',
    RUNNING: 'RUNNING',
});

export class Blackboard {
    constructor() { this.data = new Map(); }
    set(key, value) { this.data.set(key, value); }
    get(key) { return this.data.get(key); }
    has(key) { return this.data.has(key); }
    delete(key) { return this.data.delete(key); }
    clear() { this.data.clear(); }
}

function checkStatus(status, node) {
    if (status !== Status.SUCCESS && status !== Status.FAIL && status !== Status.RUNNING) {
        throw new Error(
            `Le nœud "${node.name}" a retourné un statut invalide : ${String(status)} ` +
            `(attendu : Status.SUCCESS, Status.FAIL ou Status.RUNNING)`
        );
    }
    return status;
}

function requireNumber(value, what, node) {
    if (typeof value !== 'number' || Number.isNaN(value)) {
        throw new Error(`Le nœud "${node.name}" a besoin de ${what} (nombre) dans le contexte`);
    }
    return value;
}

class TreeNode {
    constructor(name) { this.name = name; }
    tick(ctx, mem) { return checkStatus(this.run(ctx, mem), this); }
    run() { throw new Error(`run() non implémenté pour "${this.name}"`); }
}



export class Sequence extends TreeNode {
    constructor(name, children = [], { reactive = false } = {}) {
        super(name);
        this.children = children;
        this.reactive = reactive;
    }

    addChild(child) { this.children.push(child); return this; }

    run(ctx, mem) {
        let i = this.reactive ? 0 : (mem.get(this) ?? 0);
        for (; i < this.children.length; i++) {
            const status = this.children[i].tick(ctx, mem);
            if (status === Status.RUNNING) {
                if (!this.reactive) mem.set(this, i);
                return status;
            }
            if (status === Status.FAIL) {
                mem.delete(this);
                return status;
            }
        }
        mem.delete(this);
        return Status.SUCCESS;
    }
}

export class Selector extends TreeNode {
    constructor(name, children = [], { reactive = false } = {}) {
        super(name);
        this.children = children;
        this.reactive = reactive;
    }

    addChild(child) { this.children.push(child); return this; }

    run(ctx, mem) {
        let i = this.reactive ? 0 : (mem.get(this) ?? 0);
        for (; i < this.children.length; i++) {
            const status = this.children[i].tick(ctx, mem);
            if (status === Status.RUNNING) {
                if (!this.reactive) mem.set(this, i);
                return status;
            }
            if (status === Status.SUCCESS) {
                mem.delete(this);
                return status;
            }
        }
        mem.delete(this);
        return Status.FAIL;
    }
}

// --- Feuilles ---------------------------------------------------------------

export class Action extends TreeNode {
    constructor(name, callback) { super(name); this.callback = callback; }
    run(ctx) { return this.callback(ctx); }
}

export class Condition extends TreeNode {
    constructor(name, predicate) { super(name); this.predicate = predicate; }
    run(ctx) { return this.predicate(ctx) ? Status.SUCCESS : Status.FAIL; }
}

export class Wait extends TreeNode {
    constructor(name, duration) { super(name); this.duration = duration; }
    run(ctx, mem) {
        const elapsed = (mem.get(this) ?? 0) + requireNumber(ctx.dt, 'dt', this);
        if (elapsed >= this.duration) {
            mem.delete(this);
            return Status.SUCCESS;
        }
        mem.set(this, elapsed);
        return Status.RUNNING;
    }
}



export class Inverter extends TreeNode {
    constructor(name, child) { super(name); this.child = child; }
    run(ctx, mem) {
        const status = this.child.tick(ctx, mem);
        if (status === Status.SUCCESS) return Status.FAIL;
        if (status === Status.FAIL) return Status.SUCCESS;
        return Status.RUNNING;
    }
}

export class Succeeder extends TreeNode {
    constructor(name, child) { super(name); this.child = child; }
    run(ctx, mem) {
        const status = this.child.tick(ctx, mem);
        return status === Status.RUNNING ? Status.RUNNING : Status.SUCCESS;
    }
}

export class Repeater extends TreeNode {
    constructor(name, child, times = Infinity) {
        super(name);
        this.child = child;
        this.times = times;
    }
    run(ctx, mem) {
        const status = this.child.tick(ctx, mem);
        if (status === Status.RUNNING) return status;
        if (status === Status.FAIL) {
            mem.delete(this);
            return status;
        }
        const count = (mem.get(this) ?? 0) + 1;
        if (count >= this.times) {
            mem.delete(this);
            return Status.SUCCESS;
        }
        mem.set(this, count);
        return Status.RUNNING;
    }
}

export class Cooldown extends TreeNode {
    constructor(name, child, duration) {
        super(name);
        this.child = child;
        this.duration = duration;
    }
    run(ctx, mem) {
        const now = requireNumber(ctx.time, 'time', this);
        if (now < (mem.get(this) ?? -Infinity)) return Status.FAIL;
        const status = this.child.tick(ctx, mem);
        if (status !== Status.RUNNING) mem.set(this, now + this.duration);
        return status;
    }
}


export class NodeRegistry {
    constructor() {
        this.actions = new Map();
        this.conditions = new Map();
    }
    registerAction(name, callback) { this.actions.set(name, callback); }
    registerCondition(name, predicate) { this.conditions.set(name, predicate); }
    getAction(name) { return this.actions.get(name); }
    getCondition(name) { return this.conditions.get(name); }
}

export function buildTreeFromJSON(config, registry) {
    if (!config || typeof config !== 'object') {
        throw new Error('Configuration de nœud invalide (objet attendu)');
    }
    const children = () => (config.children || []).map(c => buildTreeFromJSON(c, registry));
    const child = () => {
        if (!config.child) throw new Error(`Le nœud "${config.name}" (${config.type}) nécessite un champ "child"`);
        return buildTreeFromJSON(config.child, registry);
    };

    switch (config.type) {
        case 'Sequence':
            return new Sequence(config.name, children(), { reactive: !!config.reactive });
        case 'Selector':
            return new Selector(config.name, children(), { reactive: !!config.reactive });
        case 'Condition': {
            const key = config.conditionName || config.name;
            const fn = registry.getCondition(key);
            if (!fn) throw new Error(`Condition non trouvée dans le registre : "${key}"`);
            return new Condition(config.name, fn);
        }
        case 'Action': {
            const key = config.actionName || config.name;
            const fn = registry.getAction(key);
            if (!fn) throw new Error(`Action non trouvée dans le registre : "${key}"`);
            return new Action(config.name, fn);
        }
        case 'Inverter':
            return new Inverter(config.name, child());
        case 'Succeeder':
            return new Succeeder(config.name, child());
        case 'Repeater':
            return new Repeater(config.name, child(), config.times ?? Infinity);
        case 'Wait':
            if (typeof config.duration !== 'number') {
                throw new Error(`Le nœud Wait "${config.name}" nécessite un champ "duration" (nombre)`);
            }
            return new Wait(config.name, config.duration);
        case 'Cooldown':
            if (typeof config.duration !== 'number') {
                throw new Error(`Le nœud Cooldown "${config.name}" nécessite un champ "duration" (nombre)`);
            }
            return new Cooldown(config.name, child(), config.duration);
        default:
            throw new Error(`Type de nœud inconnu : ${config.type}`);
    }
}



export class BehaviorTree {
    constructor(root = null) {
        this.root = root;
        this.memory = new Map(); // état des nœuds pour CET ennemi
    }

    setRoot(rootNode) {
        this.root = rootNode;
        this.reset();
    }

    reset() { this.memory.clear(); }

    update(ctx) {
        if (!this.root) return Status.FAIL;
        return this.root.tick(ctx, this.memory);
    }

    
    static fromJSON(config, registry) {
        return new BehaviorTree(buildTreeFromJSON(config, registry));
    }
}

