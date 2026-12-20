export const SLOT_COUNT = 4;
export const OP_COUNT = 3;

export type TagExprOperator = '&&' | '||';

export interface HashTagItem {
    tags: string[]
}

export interface ParsedTagExpr {
    slots: string[]
    ops: TagExprOperator[]
}

const emptySlots = (): string[] => [ '', '', '', '' ];
const defaultOps = (): TagExprOperator[] => [ '&&', '&&', '&&' ];

function hashTags(tags?: string[] | null): string[] {
    return (tags || []).filter((tag) => typeof tag === 'string' && tag.startsWith('#'));
}

function itemMatchesAndGroup(itemTags: string[], group: string[]): boolean {
    return group.every((tag) => itemTags.includes(tag));
}

export function parseTagExpr(expression?: string | null): ParsedTagExpr {
    const slots = emptySlots();
    const ops = defaultOps();

    if (!expression) {
        return { slots, ops };
    }

    const filled: string[] = [];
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

export function buildTagExpr(slots: string[], ops: TagExprOperator[]): string {
    const filled: { tag: string, op: TagExprOperator }[] = [];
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

function previousFilled(slots: string[], slotIndex: number): { index: number, tag: string }[] {
    const filled: { index: number, tag: string }[] = [];
    for (let i = 0; i < slotIndex; i++) {
        if (slots[i]) {
            filled.push({ index: i, tag: slots[i] });
        }
    }

    return filled;
}

function currentAndGroup(slots: string[], ops: TagExprOperator[], slotIndex: number): string[] {
    const filled = previousFilled(slots, slotIndex);
    if (!filled.length) {
        return [];
    }

    const group = [ filled[filled.length - 1].tag ];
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

export function allowedTagsForSlot(
    items: HashTagItem[],
    slots: string[],
    ops: TagExprOperator[],
    slotIndex: number
): string[] {
    const tags = new Set<string>();
    const connectingOp = slotIndex === 0 ? '||' : (ops[slotIndex - 1] || '&&');
    const group = connectingOp === '&&' ? currentAndGroup(slots, ops, slotIndex) : [];
    const pool = group.length ?
        items.filter((item) => itemMatchesAndGroup(item.tags, group)) :
        items;

    pool.forEach((item) => {
        item.tags.forEach((tag) => {
            tags.add(tag);
        });
    });

    return Array.from(tags).sort((a, b) => a.localeCompare(b, 'zh'));
}

export function collectHashTagItems(items?: { Tags?: string[] | null }[] | null): HashTagItem[] {
    return (items || []).map((item) => ({
        tags: hashTags(item.Tags)
    }));
}

function normalizeTagQuery(value: string): string {
    return value.trim().replace(/^#/, '').toLowerCase();
}

export function filterTagsByQuery(tags: string[], query: string, selected = ''): string[] {
    const trimmed = query.trim();
    if (!trimmed || trimmed === selected) {
        return tags;
    }

    const needle = normalizeTagQuery(trimmed);
    if (!needle) {
        return tags;
    }

    return tags.filter((tag) => {
        const haystack = normalizeTagQuery(tag);
        return haystack.includes(needle) || tag.toLowerCase().includes(trimmed.toLowerCase());
    });
}

export function sanitizeSlots(
    items: HashTagItem[],
    slots: string[],
    ops: TagExprOperator[]
): string[] {
    const next = slots.slice();
    let guard = 0;
    let changed = true;

    while (changed && guard < SLOT_COUNT) {
        changed = false;
        guard += 1;

        for (let index = 0; index < SLOT_COUNT; index++) {
            const allowed = allowedTagsForSlot(items, next, ops, index);
            if (next[index] && !allowed.includes(next[index])) {
                next[index] = '';
                changed = true;
            }
        }
    }

    return next;
}
