import HomePage from '@app/domains/home/pages/HomePage.vue';
import {flushPromises, shallowMount} from '@vue/test-utils';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const {createMockAxios, createMockFsHelpers, createMockStringTs, createMockFamilyServices, createMockFamilyStores} =
    await vi.hoisted(() => import('../../../../../../helpers'));

const {mockGetRequest, mockGoToRoute, mockIsLoggedIn, mockRetrieveAll, mockGetAll, mockPlay} = vi.hoisted(() => ({
    mockGetRequest: vi.fn<() => Promise<unknown>>(),
    mockGoToRoute: vi.fn<() => Promise<void>>(),
    mockIsLoggedIn: {value: true},
    mockRetrieveAll: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    mockGetAll: {value: [] as {set?: {year?: number | null}}[]},
    mockPlay: vi.fn<(sound: string) => void>(),
}));

vi.mock('axios', () => createMockAxios());
vi.mock('string-ts', () => createMockStringTs());
vi.mock('@script-development/fs-helpers', () => createMockFsHelpers());
vi.mock('@app/services', () =>
    createMockFamilyServices({
        familyHttpService: {getRequest: mockGetRequest},
        familyAuthService: {isLoggedIn: mockIsLoggedIn},
        familyRouterService: {goToRoute: mockGoToRoute},
        familySoundService: {play: mockPlay},
    }),
);
vi.mock('@app/stores', () =>
    createMockFamilyStores({familySetStoreModule: {retrieveAll: mockRetrieveAll, getAll: mockGetAll}}),
);

const mockStatsResponse = {
    totalSets: 5,
    totalSetQuantity: 8,
    setsByStatus: {sealed: 2, built: 3},
    totalStorageLocations: 3,
    totalUniqueParts: 12,
    totalPartsQuantity: 150,
};

describe('HomePage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockIsLoggedIn.value = true;
        mockGetAll.value = [];
        // clearAllMocks() clears calls but preserves implementations, so a rejection
        // configured by one test would leak into the next. Re-arm the happy path here.
        mockRetrieveAll.mockResolvedValue(undefined);
    });

    describe('when logged out', () => {
        it('should show landing page', () => {
            // Arrange
            mockIsLoggedIn.value = false;

            // Act
            const wrapper = shallowMount(HomePage);

            // Assert
            expect(wrapper.text()).toContain('home.brandTitle');
            expect(wrapper.text()).toContain('home.tagline');
            expect(wrapper.findComponent({name: 'NavLink'}).exists()).toBe(true);
        });

        it('should render three LegoBricks in hero section', () => {
            // Arrange
            mockIsLoggedIn.value = false;

            // Act
            const wrapper = shallowMount(HomePage);

            // Assert
            const bricks = wrapper.findAllComponents({name: 'LegoBrick'});
            expect(bricks).toHaveLength(3);
            expect(bricks.find((b) => b.props('color') === '#F5C518')).toBeDefined();
            expect(bricks.find((b) => b.props('color') === '#C41A16')).toBeDefined();
            expect(bricks.find((b) => b.props('color') === '#0055BF')).toBeDefined();
        });

        it('should navigate to the login page when the login link is clicked', async () => {
            // Arrange
            mockIsLoggedIn.value = false;
            const wrapper = shallowMount(HomePage);

            // Act
            await wrapper.findComponent({name: 'NavLink'}).trigger('click');

            // Assert
            expect(wrapper.findComponent({name: 'NavLink'}).text()).toBe('auth.logIn');
            expect(mockGoToRoute).toHaveBeenCalledExactlyOnceWith('login');
        });

        it.each([
            {position: 'top', index: 0},
            {position: 'middle', index: 1},
            {position: 'bottom', index: 2},
        ])('should lift only the $position brick while it is hovered and pressed', async ({index}) => {
            // Arrange
            mockIsLoggedIn.value = false;
            const wrapper = shallowMount(HomePage);
            const lifts = () =>
                wrapper
                    .findAll<HTMLElement>('.brick-anim-pickup')
                    .map((brick) => brick.element.style.transform.replace(/^translateY\((.*)\)$/, '$1'));
            const liftsWith = (lift: string) => [0, 1, 2].map((position) => (position === index ? lift : '0px'));
            const brick = wrapper.findAll('.brick-anim-pickup')[index];

            // Act & Assert
            await brick?.trigger('mouseenter');
            expect(lifts()).toStrictEqual(liftsWith('-6px'));
            await brick?.trigger('mousedown');
            expect(lifts()).toStrictEqual(liftsWith('-10px'));
            await brick?.trigger('mouseup');
            expect(lifts()).toStrictEqual(liftsWith('-6px'));
            await brick?.trigger('mouseleave');
            expect(lifts()).toStrictEqual(liftsWith('0px'));
            expect(mockPlay.mock.calls).toStrictEqual([['snap'], ['thud']]);
        });

        it('should not fetch stats', () => {
            // Arrange
            mockIsLoggedIn.value = false;

            // Act
            shallowMount(HomePage);

            // Assert
            expect(mockGetRequest).not.toHaveBeenCalled();
        });
    });

    describe('when logged in', () => {
        it('should fetch stats on mount', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: mockStatsResponse});

            // Act
            shallowMount(HomePage);
            await flushPromises();

            // Assert
            expect(mockGetRequest).toHaveBeenCalledWith('/family/stats');
        });

        it('should show loading state while fetching', () => {
            // Arrange
            mockGetRequest.mockReturnValue(new Promise(() => {}));

            // Act
            const wrapper = shallowMount(HomePage);

            // Assert
            expect(wrapper.text()).toContain('home.loadingStats');
        });

        it('should render dashboard title', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: mockStatsResponse});

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert
            expect(wrapper.findComponent({name: 'PageHeader'}).props('title')).toBe('home.dashboardTitle');
        });

        it('should render stat cards with correct values', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: mockStatsResponse});

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert
            const statCards = wrapper.findAllComponents({name: 'StatCard'});
            expect(statCards.length).toBeGreaterThanOrEqual(3);
            expect(statCards[0]?.props('value')).toBe('5');
            expect(statCards[1]?.props('value')).toBe('3');
            expect(statCards[2]?.props('value')).toBe('12');
        });

        it('should show total quantity when different from total sets', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: mockStatsResponse});

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert
            expect(wrapper.text()).toContain('home.totalIncludingDuplicates');
        });

        it('should not show total quantity when equal to total sets', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: {...mockStatsResponse, totalSets: 5, totalSetQuantity: 5}});

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert
            expect(wrapper.text()).not.toContain('home.totalIncludingDuplicates');
        });

        it('should render sets by status', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: mockStatsResponse});

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert
            const statusCards = wrapper.findAllComponents({name: 'StatCard'}).filter((c) => {
                const label = (c.props() as {label: string}).label;
                return label === 'sets.sealed' || label === 'sets.built';
            });
            expect(statusCards.length).toBe(2);
        });

        it('should label every status with its own count, and an unknown status by its raw name', async () => {
            // Arrange
            const setsByStatus = {
                sealed: 1,
                built: 2,
                in_progress: 3,
                in_storage: 4,
                incomplete: 5,
                wishlist: 6,
                sold: 7,
            };
            mockGetRequest.mockResolvedValue({data: {...mockStatsResponse, setsByStatus}});

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert — the first three cards are the headline stats
            const statusCards = wrapper.findAllComponents({name: 'StatCard'}).slice(3);
            expect(
                statusCards.map((card) => Object.values(card.props() as {label: string; value: string})),
            ).toStrictEqual([
                ['sets.sealed', '1'],
                ['sets.built', '2'],
                ['sets.inProgress', '3'],
                ['sets.inStorage', '4'],
                ['sets.incomplete', '5'],
                ['sets.wishlist', '6'],
                ['sold', '7'],
            ]);
        });

        it('should show the piece count only when parts are stored', async () => {
            // Arrange
            mockGetRequest.mockResolvedValueOnce({data: mockStatsResponse});
            mockGetRequest.mockResolvedValueOnce({data: {...mockStatsResponse, totalPartsQuantity: 0}});

            // Act
            const withParts = shallowMount(HomePage);
            const withoutParts = shallowMount(HomePage);
            await flushPromises();

            // Assert
            expect(withParts.text()).toContain('home.totalPieces');
            expect(withoutParts.text()).not.toContain('home.totalPieces');
        });

        it('should render quick action links', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: mockStatsResponse});

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert
            const navLinks = wrapper.findAllComponents({name: 'NavLink'});
            expect(navLinks.length).toBe(6);
            expect(wrapper.text()).toContain('navigation.sets');
            expect(wrapper.text()).toContain('navigation.storage');
            expect(wrapper.text()).toContain('navigation.parts');
            expect(wrapper.text()).toContain('home.actionScan');
            expect(wrapper.text()).toContain('home.actionIdentify');
            expect(wrapper.text()).toContain('home.actionImport');
        });

        it('should navigate to sets when quick action is clicked', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: mockStatsResponse});
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Act
            const navLinks = wrapper.findAllComponents({name: 'NavLink'});
            const setsLink = navLinks.find((link) => link.text().includes('navigation.sets'));
            await setsLink?.trigger('click');
            await flushPromises();

            // Assert
            expect(mockGoToRoute).toHaveBeenCalledWith('sets');
        });

        it('should navigate to storage when quick action is clicked', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: mockStatsResponse});
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Act
            const navLinks = wrapper.findAllComponents({name: 'NavLink'});
            const storageLink = navLinks.find((link) => link.text().includes('navigation.storage'));
            await storageLink?.trigger('click');
            await flushPromises();

            // Assert
            expect(mockGoToRoute).toHaveBeenCalledWith('storage');
        });

        it.each([
            {label: 'navigation.parts', route: 'parts'},
            {label: 'home.actionScan', route: 'sets-scan'},
            {label: 'home.actionIdentify', route: 'sets-identify'},
            {label: 'home.actionImport', route: 'settings'},
        ])('should navigate to $route when quick action $label is clicked', async ({label, route}) => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: mockStatsResponse});
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Act
            const link = wrapper.findAllComponents({name: 'NavLink'}).find((candidate) => candidate.text() === label);
            await link?.trigger('click');
            await flushPromises();

            // Assert
            expect(mockGoToRoute).toHaveBeenCalledExactlyOnceWith(route);
        });

        it('should handle empty stats', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({
                data: {
                    totalSets: 0,
                    totalSetQuantity: 0,
                    setsByStatus: {},
                    totalStorageLocations: 0,
                    totalUniqueParts: 0,
                    totalPartsQuantity: 0,
                },
            });

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert
            expect(wrapper.text()).not.toContain('home.setsByStatus');
            expect(wrapper.text()).toContain('home.quickActions');
        });

        it('should fetch sets on mount', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: mockStatsResponse});

            // Act
            shallowMount(HomePage);
            await flushPromises();

            // Assert
            expect(mockRetrieveAll).toHaveBeenCalled();
        });

        it('should not fetch sets when logged out', () => {
            // Arrange
            mockIsLoggedIn.value = false;

            // Act
            shallowMount(HomePage);

            // Assert
            expect(mockRetrieveAll).not.toHaveBeenCalled();
        });

        it('should render year distribution chart when sets have year data', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: mockStatsResponse});
            mockGetAll.value = [{set: {year: 2020}}, {set: {year: 2020}}, {set: {year: 2015}}];

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert
            expect(wrapper.text()).toContain('home.yearDistribution');
            expect(wrapper.findComponent({name: 'YearDistributionChart'}).exists()).toBe(true);
            expect(wrapper.findComponent({name: 'CardContainer'}).exists()).toBe(true);
        });

        it('should pass correct distribution to chart', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: mockStatsResponse});
            mockGetAll.value = [{set: {year: 2020}}, {set: {year: 2020}}, {set: {year: 2015}}];

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert
            const chart = wrapper.findComponent({name: 'YearDistributionChart'});
            const distribution = chart.props('distribution') as Map<number, number>;
            expect(distribution.get(2020)).toBe(2);
            expect(distribution.get(2015)).toBe(1);
        });

        it('should show empty message when no sets have year data', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: mockStatsResponse});
            mockGetAll.value = [];

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert
            expect(wrapper.text()).toContain('home.yearDistributionEmpty');
            expect(wrapper.findComponent({name: 'YearDistributionChart'}).exists()).toBe(false);
        });

        it('should filter out sets with null year', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: mockStatsResponse});
            mockGetAll.value = [{set: {year: 2020}}, {set: {year: null}}, {set: {year: undefined}}, {set: undefined}];

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert
            const chart = wrapper.findComponent({name: 'YearDistributionChart'});
            const distribution = chart.props('distribution') as Map<number, number>;
            expect(distribution.size).toBe(1);
            expect(distribution.get(2020)).toBe(1);
        });

        it('should not show year distribution while sets are loading', () => {
            // Arrange
            mockGetRequest.mockReturnValue(new Promise(() => {}));
            mockGetAll.value = [{set: {year: 2020}}];

            // Act
            const wrapper = shallowMount(HomePage);

            // Assert
            expect(wrapper.findComponent({name: 'YearDistributionChart'}).exists()).toBe(false);
            expect(wrapper.text()).not.toContain('home.yearDistribution');
        });
    });

    describe('when a request fails', () => {
        it('should clear the loading state when the stats request rejects', async () => {
            // Arrange
            mockGetRequest.mockRejectedValue(new Error('network down'));

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert — the dashboard must not hang on the loading text forever
            expect(wrapper.text()).not.toContain('home.loadingStats');
        });

        it('should surface an error message when the stats request rejects', async () => {
            // Arrange
            mockGetRequest.mockRejectedValue(new Error('network down'));

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert
            expect(wrapper.text()).toContain('home.statsError');
        });

        it('should clear the loading state when the sets request rejects', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: mockStatsResponse});
            mockRetrieveAll.mockRejectedValue(new Error('network down'));

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert
            expect(wrapper.text()).not.toContain('home.loadingStats');
        });

        it('should surface an error message when the sets request rejects', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: mockStatsResponse});
            mockRetrieveAll.mockRejectedValue(new Error('network down'));

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert
            expect(wrapper.text()).toContain('home.setsError');
        });

        it('should not claim the year data is empty when the sets request rejects', async () => {
            // Arrange — an empty-state message would be a lie; the fetch failed, it is not empty
            mockGetRequest.mockResolvedValue({data: mockStatsResponse});
            mockRetrieveAll.mockRejectedValue(new Error('network down'));

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert
            expect(wrapper.text()).not.toContain('home.yearDistributionEmpty');
        });

        it('should still render the sets section when only the stats request rejects', async () => {
            // Arrange — the two calls are independent; a stats failure must not blank the sets
            mockGetRequest.mockRejectedValue(new Error('network down'));
            mockGetAll.value = [{set: {year: 2020}}, {set: {year: 2015}}];

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert
            expect(wrapper.text()).toContain('home.yearDistribution');
            expect(wrapper.findComponent({name: 'YearDistributionChart'}).exists()).toBe(true);
        });

        it('should still render quick actions when the stats request rejects', async () => {
            // Arrange
            mockGetRequest.mockRejectedValue(new Error('network down'));

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert
            expect(wrapper.text()).toContain('home.quickActions');
        });

        it('should not surface a stats error when both requests succeed', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: mockStatsResponse});

            // Act
            const wrapper = shallowMount(HomePage);
            await flushPromises();

            // Assert
            expect(wrapper.text()).not.toContain('home.statsError');
            expect(wrapper.text()).not.toContain('home.setsError');
        });
    });
});
