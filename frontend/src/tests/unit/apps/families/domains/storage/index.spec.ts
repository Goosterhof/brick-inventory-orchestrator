import {routes} from '@app/domains/storage';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@app/domains/storage/pages/StorageOverviewPage.vue', () => ({default: {name: 'StorageOverviewPage'}}));
vi.mock('@app/domains/storage/pages/AddStoragePage.vue', () => ({default: {name: 'AddStoragePage'}}));
vi.mock('@app/domains/storage/pages/StorageDetailPage.vue', () => ({default: {name: 'StorageDetailPage'}}));
vi.mock('@app/domains/storage/pages/EditStoragePage.vue', () => ({default: {name: 'EditStoragePage'}}));

const expectedRoutes = [
    {path: '/storage', name: 'storage', title: 'pageTitle.storage', page: 'StorageOverviewPage'},
    {path: '/storage/add', name: 'storage-add', title: 'pageTitle.addStorage', page: 'AddStoragePage'},
    {path: '/storage/:id', name: 'storage-detail', title: 'pageTitle.storageDetail', page: 'StorageDetailPage'},
    {path: '/storage/:id/edit', name: 'storage-edit', title: 'pageTitle.editStorage', page: 'EditStoragePage'},
];

describe('storage routes', () => {
    it('should declare every storage route behind the login', () => {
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
