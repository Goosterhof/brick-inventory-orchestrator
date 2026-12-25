import {routes} from '@app/domains/sets';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@app/domains/sets/pages/SetsOverviewPage.vue', () => ({default: {name: 'SetsOverviewPage'}}));
vi.mock('@app/domains/sets/pages/AddSetPage.vue', () => ({default: {name: 'AddSetPage'}}));
vi.mock('@app/domains/sets/pages/ScanSetPage.vue', () => ({default: {name: 'ScanSetPage'}}));
vi.mock('@app/domains/sets/pages/IdentifyBrickPage.vue', () => ({default: {name: 'IdentifyBrickPage'}}));
vi.mock('@app/domains/sets/pages/SetDetailPage.vue', () => ({default: {name: 'SetDetailPage'}}));
vi.mock('@app/domains/sets/pages/EditSetPage.vue', () => ({default: {name: 'EditSetPage'}}));

const expectedRoutes = [
    {path: '/sets', name: 'sets', title: 'pageTitle.sets', page: 'SetsOverviewPage'},
    {path: '/sets/add', name: 'sets-add', title: 'pageTitle.addSet', page: 'AddSetPage'},
    {path: '/sets/scan', name: 'sets-scan', title: 'pageTitle.scanSet', page: 'ScanSetPage'},
    {path: '/sets/identify', name: 'sets-identify', title: 'pageTitle.identifyBrick', page: 'IdentifyBrickPage'},
    {path: '/sets/:id', name: 'sets-detail', title: 'pageTitle.setDetail', page: 'SetDetailPage'},
    {path: '/sets/:id/edit', name: 'sets-edit', title: 'pageTitle.editSet', page: 'EditSetPage'},
];

describe('sets routes', () => {
    it('should declare every sets route behind the login', () => {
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
