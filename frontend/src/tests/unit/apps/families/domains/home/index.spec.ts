import {routes} from '@app/domains/home';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@app/domains/home/pages/HomePage.vue', () => ({default: {name: 'HomePage'}}));

describe('home routes', () => {
    it('should declare the home route, open to visitors who are not logged in', () => {
        // Assert — no authOnly: the logged-out landing page lives here
        expect(routes.map(({path, name, meta}) => ({path, name, meta}))).toStrictEqual([
            {path: '/', name: 'home', meta: {title: 'pageTitle.home'}},
        ]);
    });

    it('should lazy-load the home page', async () => {
        // Act
        const page = await routes[0].component();

        // Assert
        expect(page.default).toStrictEqual({name: 'HomePage'});
    });
});
