const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../themes/modern-academic/static/js/main.js'), 'utf8');
const original = '/images/profile.jpeg';
const alternate = '/images/profile-with-dog.jpeg';
const values = new Map();
const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
};

function page(store = storage, hasAvatar = true) {
    const image = {src: original, dataset: {alternateSrc: alternate}, getAttribute: () => original};
    const loads = [];
    const context = {
        window: {sessionStorage: store},
        document: {
            addEventListener() {},
            createElement: () => ({}),
            head: {appendChild() {}},
            querySelector(selector) {
                if (selector === '.profile-image[data-alternate-src]') return hasAvatar ? image : null;
                throw new Error(`Unexpected selector: ${selector}`);
            },
        },
        Image: class {
            set src(value) { this.url = value; loads.push(this); }
        },
    };
    vm.createContext(context);
    vm.runInContext(source, context);
    context.initializeProfileImageRotation();
    return {image, loads};
}

for (const expected of [alternate, original, alternate]) {
    const current = page();
    assert.equal(current.loads[0].url, expected, 'Each reload must alternate the photo');
    assert.equal(current.image.src, original, 'Keep the original visible until the chosen photo loads');
    current.loads[0].onload();
    assert.equal(current.image.src, expected);
}

values.clear();
const failedLoad = page();
assert.equal(failedLoad.image.src, original, 'A failed image download must leave the original available');
assert.equal(values.size, 0, 'Do not remember a photo that has not loaded');

const blocked = page({getItem() { throw new Error('Blocked'); }, setItem() { throw new Error('Blocked'); }});
assert.doesNotThrow(() => blocked.loads[0].onload());
assert.equal(blocked.image.src, alternate, 'Blocked storage must not prevent showing the new photo');
assert.equal(page(storage, false).loads.length, 0, 'Other pages must not load profile photos');
console.log('Profile refresh alternation, loading failure and blocked storage checks passed.');
