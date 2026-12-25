import {routes} from '@app/domains/parts';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@app/domains/parts/pages/PartsPage.vue', () => ({default: {name: 'PartsPage'}}));
vi.mock('@app/domains/parts/pages/PartsMissingPage.vue', () => ({default: {name: 'PartsMissingPage'}}));
vi.mock('@app/domains/parts/pages/PartsUnsortedPage.vue', () => ({default: {name: 'PartsUnsortedPage'}}));

const expectedRoutes = [
    {path: '/parts', name: 'parts', title: 'pageTitle.parts', page: 'PartsPage'},
    {path: '/parts/missing', name: 'parts-missing', title: 'pageTitle.partsMissing', page: 'PartsMissingPage'},
    {path: '/parts/unsorted', name: 'parts-unsorted', title: 'pageTitle.partsUnsorted', page: 'PartsUnsortedPage'},
];

describe('parts routes', () => {
    it('should declare every parts route behind the login', () => {
        // Assert
        expect(routes.map(({path, name, meta}) => ({path, name, meta}))).toStrictEqual(
            expectedRoutes.map(({path, name, title}) => ({path, name, meta: {authOnly: true, title}})),
        );
    });

    it('should lazy-load the page that belongs to each route', async () => {
        // Act
        const pages = await Promise.all(routes.map((route) => route.component()));

        // Assert
        expect(pages.map((page) => page.default)).toStrictEqual(expectedRoutes.map(({page}) => ({name: page})));
    });
});
