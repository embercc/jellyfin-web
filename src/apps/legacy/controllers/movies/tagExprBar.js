const SLOT_COUNT = 4;
const OP_COUNT = 3;

function hashTags(tags) {
    return (tags || []).filter((tag) => typeof tag === 'string' && tag.startsWith('#'));
}

function itemHasTag(itemTags, tag) {
    return itemTags.includes(tag);
}

function itemMatchesAndGroup(itemTags, group) {
    return group.every((tag) => itemHasTag(itemTags, tag));
}

export function parseTagExpr(expression) {
    const slots = ['', '', '', ''];
    const ops = ['&&', '&&', '&&'];

    if (!expression) {
        return { slots, ops };
    }

    const filled = [];
    const orParts = String(expression).split('||');
    orParts.forEach((orPart, orIndex) => {
        const andParts = orPart.split('&&').map((part) => part.trim()).filter(Boolean);
        andParts.forEach((tag, andIndex) => {
            if (filled.length >= SLOT_COUNT) {
                return;
            }

            if (filled.length > 0) {
                ops[filled.length - 1] = (andIndex === 0 && orIndex > 0) ? '||' : '&&';
            }

            filled.push(tag);
        });
    });

    filled.forEach((tag, index) => {
        slots[index] = tag;
    });

    return { slots, ops };
}

export function buildTagExpr(slots, ops) {
    const filled = [];
    slots.forEach((tag, index) => {
        if (!tag) {
            return;
        }

        filled.push({
            tag,
            op: filled.length === 0 ? '&&' : (ops[index - 1] || '&&')
        });
    });

    if (!filled.length) {
        return '';
    }

    return filled.map((entry, index) => (index === 0 ? entry.tag : `${entry.op}${entry.tag}`)).join('');
}

function previousFilled(slots, slotIndex) {
    const filled = [];
    for (let i = 0; i < slotIndex; i++) {
        if (slots[i]) {
            filled.push({ index: i, tag: slots[i] });
        }
    }

    return filled;
}

function currentAndGroup(slots, ops, slotIndex) {
    const filled = previousFilled(slots, slotIndex);
    if (!filled.length) {
        return [];
    }

    const group = [filled[filled.length - 1].tag];
    for (let i = filled.length - 1; i > 0; i--) {
        const laterIndex = filled[i].index;
        const connectingOp = ops[laterIndex - 1] || '&&';
        if (connectingOp !== '&&') {
            break;
        }

        group.unshift(filled[i - 1].tag);
    }

    return group;
}

export function allowedTagsForSlot(items, slots, ops, slotIndex) {
    const tags = new Set();
    const connectingOp = slotIndex === 0 ? '||' : (ops[slotIndex - 1] || '&&');
    const group = connectingOp === '&&' ? currentAndGroup(slots, ops, slotIndex) : [];
    const pool = group.length
        ? items.filter((item) => itemMatchesAndGroup(item.tags, group))
        : items;

    pool.forEach((item) => {
        item.tags.forEach((tag) => tags.add(tag));
    });

    return Array.from(tags).sort((a, b) => a.localeCompare(b, 'zh'));
}

export function collectHashTagItems(items) {
    return (items || []).map((item) => ({
        tags: hashTags(item.Tags)
    }));
}

function fillSelect(select, values, selected) {
    const current = selected || '';
    select.innerHTML = '';

    const empty = document.createElement('option');
    empty.value = '';
    empty.textContent = '';
    select.appendChild(empty);

    values.forEach((value) => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = value;
        select.appendChild(option);
    });

    if (current && values.includes(current)) {
        select.value = current;
        return current;
    }

    select.value = '';
    return '';
}

export function bindTagExprBar(tabContent, options) {
    const bar = tabContent.querySelector('.tagExprBar');
    if (!bar) {
        return {
            syncFromQuery: () => {},
            refreshAllowedTags: () => {},
            getExpression: () => ''
        };
    }

    const slotSelects = Array.from(bar.querySelectorAll('.tagExprSlot'));
    const opSelects = Array.from(bar.querySelectorAll('.tagExprOp'));
    let items = [];
    let applying = false;

    const readSlots = () => slotSelects.map((select) => select.value);
    const readOps = () => opSelects.map((select) => select.value || '&&');

    const applyAllowedTags = () => {
        const slots = readSlots();
        const ops = readOps();
        let changed = false;

        slotSelects.forEach((select, index) => {
            const allowed = allowedTagsForSlot(items, slots, ops, index);
            const nextValue = fillSelect(select, allowed, slots[index]);
            if (slots[index] && nextValue !== slots[index]) {
                slots[index] = '';
                changed = true;
            } else {
                slots[index] = nextValue;
            }
        });

        return changed;
    };

    const emitChange = () => {
        const slots = readSlots();
        const ops = readOps();
        options.onChange(buildTagExpr(slots, ops), slots, ops);
    };

    const refreshAllowedTags = (nextItems) => {
        if (nextItems) {
            items = nextItems;
        }

        applying = true;
        let guard = 0;
        while (applyAllowedTags() && guard < SLOT_COUNT) {
            guard += 1;
        }
        applying = false;
    };

    const syncFromQuery = (expression) => {
        const parsed = parseTagExpr(expression);
        applying = true;
        slotSelects.forEach((select, index) => {
            const tag = parsed.slots[index] || '';
            if (tag && !Array.from(select.options).some((option) => option.value === tag)) {
                const option = document.createElement('option');
                option.value = tag;
                option.textContent = tag;
                select.appendChild(option);
            }
            select.value = tag;
        });
        opSelects.forEach((select, index) => {
            select.value = parsed.ops[index] || '&&';
        });
        applying = false;
        refreshAllowedTags();
    };

    bar.addEventListener('change', () => {
        if (applying) {
            return;
        }

        refreshAllowedTags();
        emitChange();
    });

    const getExpression = () => buildTagExpr(readSlots(), readOps());

    return {
        syncFromQuery,
        refreshAllowedTags,
        getExpression
    };
}

export { OP_COUNT, SLOT_COUNT };
