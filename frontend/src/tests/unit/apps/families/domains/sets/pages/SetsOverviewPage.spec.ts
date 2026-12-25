import type {ComponentPublicInstance} from 'vue';

import SetsOverviewPage from '@app/domains/sets/pages/SetsOverviewPage.vue';
import {exportCsv} from '@shared/helpers/csv';
import {flushPromises, shallowMount} from '@vue/test-utils';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const {
    createMockAxios,
    createMockFsHelpers,
    createMockStringTs,
    createMockFamilyServices,
    createMockFamilyStores,
    createMockUiInputs,
} = await vi.hoisted(() => import('../../../../../../helpers'));

vi.mock('axios', () => createMockAxios());
vi.mock('string-ts', () => createMockStringTs());
vi.mock('@script-development/fs-helpers', () => createMockFsHelpers());
vi.mock('@script-development/ui-inputs', () => createMockUiInputs());

vi.mock('@phosphor-icons/vue', () => ({PhCaretRight: {template: '<i />', props: ['size', 'weight']}}));

vi.mock('@shared/components/CollapsibleSection.vue', () => ({
    default: {
        name: 'CollapsibleSection',
        template: '<div @click=\'$emit("toggle")\'><slot /></div>',
        props: ['title', 'count', 'expanded'],
    },
}));

vi.mock('@shared/components/EmptyState.vue', () => ({
    default: {name: 'EmptyState', template: '<span><slot /></span>', props: ['message']},
}));

vi.mock('@shared/components/FilterChip.vue', () => ({
    default: {name: 'FilterChip', template: '<button @click=\'$emit("click")\'><slot /></button>', props: ['active']},
}));

vi.mock('@shared/components/PageHeader.vue', () => ({
    default: {name: 'PageHeader', template: '<header><h1>{{ title }}</h1><slot /></header>', props: ['title']},
}));

vi.mock('@shared/components/PrimaryButton.vue', () => ({
    default: {
        name: 'PrimaryButton',
        template: '<button @click=\'$emit("click")\'><slot /></button>',
        props: ['variant'],
    },
}));

vi.mock('@shared/helpers/csv', () => ({
    downloadCsv: vi.fn<() => void>(),
    toCsv: vi.fn<() => string>(),
    exportCsv: vi.fn<() => void>(),
}));

vi.mock('@app/domains/sets/components/SetListItem.vue', () => ({
    default: {
        name: 'SetListItem',
        template:
            '<div @click="$emit(\'click\')">' +
            '<span>{{ familySet.set?.name ?? familySet.setNum }}</span>' +
            '<span>{{ familySet.setNum }}</span>' +
            '<span>sets.{{ familySet.status }}</span>' +
            '<span>{{ familySet.quantity }}x</span>' +
            '</div>',
        props: ['familySet', 'completionPercentage', 'completionLoading'],
    },
}));

const {mockRetrieveAll, mockGoToRoute, mockAllItems, mockIsLoading, mockGetRequest} = await vi.hoisted(async () => {
    const {ref} = await import('vue');
    return {
        mockRetrieveAll: vi.fn<() => Promise<void>>(),
        mockGoToRoute: vi.fn<() => Promise<void>>(),
        mockAllItems: ref<unknown[]>([]),
        mockIsLoading: ref(false),
        mockGetRequest: vi.fn<() => Promise<unknown>>(),
    };
});

vi.mock('@app/services', async () => {
    const {computed} = await import('vue');

    return createMockFamilyServices({
        familyAuthService: {isLoggedIn: {value: true}},
        familyHttpService: {getRequest: mockGetRequest},
        familyRouterService: {goToRoute: mockGoToRoute},
        familyLoadingService: {isLoading: computed(() => mockIsLoading.value)},
    });
});

vi.mock('@app/stores', async () => {
    const {computed} = await import('vue');

    return createMockFamilyStores({
        familySetStoreModule: {
            getAll: computed(() => mockAllItems.value),
            retrieveAll: mockRetrieveAll,
            getById: vi.fn<() => unknown>(),
            getOrFailById: vi.fn<() => Promise<unknown>>(),
            generateNew: vi.fn<() => unknown>(),
        },
    });
});

const mockAdaptedSet = {
    id: 1,
    setId: 10,
    setNum: '75192-1',
    quantity: 2,
    status: 'built' as const,
    purchaseDate: '2024-01-15',
    notes: 'Test notes',
    set: {
        id: 10,
        setNum: '75192-1',
        name: 'Millennium Falcon',
        year: 2017,
        theme: {id: 158, name: 'Star Wars', parentId: null},
        numParts: 7541,
        imageUrl: 'https://example.com/75192.jpg',
    },
};

const renderedSetNames = (wrapper: ReturnType<typeof shallowMount>): string[] =>
    wrapper
        .findAllComponents({name: 'SetListItem'})
        .map((c) => c.props('familySet') as {set?: {name?: string}; setNum: string})
        .map((fs) => fs.set?.name ?? fs.setNum);

describe('SetsOverviewPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockAllItems.value = [];
        mockIsLoading.value = false;
        mockRetrieveAll.mockResolvedValue(undefined);
        mockGetRequest.mockResolvedValue({data: []});
    });

    it('should render page title', async () => {
        // Arrange & Act
        const wrapper = shallowMount(SetsOverviewPage, {global: {stubs: {FormField: false, TextInput: false}}});
        await flushPromises();

        // Assert
        expect(wrapper.findComponent({name: 'PageHeader'}).props('title')).toBe('sets.title');
    });

    it('should call retrieveAll on mount', async () => {
        // Arrange & Act
        shallowMount(SetsOverviewPage, {global: {stubs: {FormField: false, TextInput: false}}});
        await flushPromises();

        // Assert
        expect(mockRetrieveAll).toHaveBeenCalled();
    });

    it('should render set list items when sets exist', async () => {
        // Arrange
        mockAllItems.value = [mockAdaptedSet];

        // Act
        const wrapper = shallowMount(SetsOverviewPage, {global: {stubs: {FormField: false, TextInput: false}}});
        await flushPromises();

        // Assert
        expect(wrapper.findComponent({name: 'SetListItem'}).exists()).toBe(true);
        expect(renderedSetNames(wrapper)).toContain('Millennium Falcon');
    });

    it('should show empty state when no sets exist', async () => {
        // Arrange
        mockAllItems.value = [];

        // Act
        const wrapper = shallowMount(SetsOverviewPage, {global: {stubs: {FormField: false, TextInput: false}}});
        await flushPromises();

        // Assert
        expect(wrapper.findComponent({name: 'EmptyState'}).props('message')).toBe('sets.noSets');
    });

    it('should show loading state initially', () => {
        // Arrange
        mockIsLoading.value = true;

        // Act
        const wrapper = shallowMount(SetsOverviewPage, {global: {stubs: {FormField: false, TextInput: false}}});

        // Assert
        expect(wrapper.text()).toContain('common.loading');
    });

    it('should navigate to scan page when scan button is clicked', async () => {
        // Arrange
        mockAllItems.value = [];
        const wrapper = shallowMount(SetsOverviewPage, {global: {stubs: {FormField: false, TextInput: false}}});
        await flushPromises();

        // Act
        const scanButton = wrapper
            .findAllComponents({name: 'PrimaryButton'})
            .find((btn) => btn.text() === 'sets.scanSet');
        await scanButton?.trigger('click');
        await flushPromises();

        // Assert
        expect(mockGoToRoute).toHaveBeenCalledWith('sets-scan');
    });

    it('should navigate to add page when add button is clicked', async () => {
        // Arrange
        mockAllItems.value = [];
        const wrapper = shallowMount(SetsOverviewPage, {global: {stubs: {FormField: false, TextInput: false}}});
        await flushPromises();

        // Act
        const addButton = wrapper
            .findAllComponents({name: 'PrimaryButton'})
            .find((btn) => btn.text() === 'sets.addSet');
        await addButton?.trigger('click');
        await flushPromises();

        // Assert
        expect(mockGoToRoute).toHaveBeenCalledWith('sets-add');
    });

    it('should navigate to detail page when a set list item is clicked', async () => {
        // Arrange
        mockAllItems.value = [mockAdaptedSet];
        const wrapper = shallowMount(SetsOverviewPage, {global: {stubs: {FormField: false, TextInput: false}}});
        await flushPromises();

        // Act
        (wrapper.findComponent({name: 'SetListItem'}).vm as ComponentPublicInstance).$emit('click');
        await flushPromises();

        // Assert
        expect(mockGoToRoute).toHaveBeenCalledWith('sets-detail', 1);
    });

    it('should show export button when sets exist', async () => {
        // Arrange
        mockAllItems.value = [mockAdaptedSet];

        // Act
        const wrapper = shallowMount(SetsOverviewPage, {global: {stubs: {FormField: false, TextInput: false}}});
        await flushPromises();

        // Assert
        const exportButton = wrapper
            .findAllComponents({name: 'PrimaryButton'})
            .find((btn) => btn.text() === 'common.export');
        expect(exportButton?.exists()).toBe(true);
    });

    it('should export the filtered sets, one row per set with every column filled in its place', async () => {
        // Arrange — the wire shape has no top-level setNum; the bare entry has no nested set
        const fetchedSet = {...mockAdaptedSet, setNum: undefined};
        const bareSet = {
            id: 2,
            setId: 20,
            setNum: '99999-1',
            quantity: 1,
            status: 'built' as const,
            purchaseDate: null,
            notes: null,
        };
        const sealedSet = {...mockAdaptedSet, id: 3, status: 'sealed' as const};
        const themelessSet = {...fetchedSet, id: 4, set: {...mockAdaptedSet.set, theme: null}, notes: null};
        mockAllItems.value = [fetchedSet, bareSet, sealedSet, themelessSet];
        const wrapper = shallowMount(SetsOverviewPage, {global: {stubs: {FormField: false, TextInput: false}}});
        await flushPromises();
        const builtChip = wrapper
            .findAllComponents({name: 'FilterChip'})
            .find((candidate) => candidate.text() === 'sets.built');
        await builtChip?.trigger('click');

        // Act
        const exportButton = wrapper
            .findAllComponents({name: 'PrimaryButton'})
            .find((btn) => btn.text() === 'common.export');
        await exportButton?.trigger('click');

        // Assert
        expect(exportCsv).toHaveBeenCalledExactlyOnceWith(
            ['Set Number', 'Name', 'Year', 'Theme', 'Parts', 'Quantity', 'Status', 'Purchase Date', 'Notes'],
            [
                ['75192-1', 'Millennium Falcon', '2017', 'Star Wars', '7541', '2', 'built', '2024-01-15', 'Test notes'],
                ['99999-1', '', '', '', '', '1', 'built', '', ''],
                ['75192-1', 'Millennium Falcon', '2017', '', '7541', '2', 'built', '2024-01-15', ''],
            ],
            'lego-sets.csv',
        );
    });

    it('should not show export button when no sets exist', async () => {
        // Arrange
        mockAllItems.value = [];

        // Act
        const wrapper = shallowMount(SetsOverviewPage, {global: {stubs: {FormField: false, TextInput: false}}});
        await flushPromises();

        // Assert
        const exportButton = wrapper
            .findAllComponents({name: 'PrimaryButton'})
            .find((btn) => btn.text() === 'common.export');
        expect(exportButton).toBeUndefined();
    });

    it('should display set without set summary using setNum', async () => {
        // Arrange
        const setWithoutSummary = {
            id: 8,
            setId: 80,
            setNum: '99999-1',
            quantity: 1,
            status: 'wishlist' as const,
            purchaseDate: null,
            notes: null,
        };
        mockAllItems.value = [setWithoutSummary];
        const wrapper = shallowMount(SetsOverviewPage, {global: {stubs: {FormField: false, TextInput: false}}});
        await flushPromises();

        // Assert
        expect(renderedSetNames(wrapper)).toStrictEqual(['99999-1']);
    });

    describe('completion data fetching', () => {
        it('should fetch completion data on mount', async () => {
            // Arrange & Act
            shallowMount(SetsOverviewPage, {global: {stubs: {FormField: false, TextInput: false}}});
            await flushPromises();

            // Assert
            expect(mockGetRequest).toHaveBeenCalledWith('/family-sets/completion');
        });

        it('should pass completionLoading=true to SetListItem while completion is loading', () => {
            // Arrange — getRequest never resolves
            mockGetRequest.mockReturnValue(new Promise(() => {}));
            mockAllItems.value = [mockAdaptedSet];

            // Act
            const wrapper = shallowMount(SetsOverviewPage, {global: {stubs: {FormField: false, TextInput: false}}});

            // Assert
            const item = wrapper.findComponent({name: 'SetListItem'});
            expect(item.props('completionLoading')).toBe(true);
        });

        it('should pass matched percentage to SetListItem once data loads', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({
                data: [{familySetId: 1, setNum: '75192-1', totalParts: 100, storedParts: 78, percentage: 78}],
            });
            mockAllItems.value = [mockAdaptedSet];

            // Act
            const wrapper = shallowMount(SetsOverviewPage, {global: {stubs: {FormField: false, TextInput: false}}});
            await flushPromises();

            // Assert
            const item = wrapper.findComponent({name: 'SetListItem'});
            expect(item.props('completionPercentage')).toBe(78);
            expect(item.props('completionLoading')).toBe(false);
        });

        it('should pass null percentage to SetListItem when a set has no completion entry', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue({data: []});
            mockAllItems.value = [mockAdaptedSet];

            // Act
            const wrapper = shallowMount(SetsOverviewPage, {global: {stubs: {FormField: false, TextInput: false}}});
            await flushPromises();

            // Assert
            const item = wrapper.findComponent({name: 'SetListItem'});
            expect(item.props('completionPercentage')).toBeNull();
        });

        it('should stop showing the loading state even when completion fetch fails', async () => {
            // Arrange — completion request rejects
            mockGetRequest.mockRejectedValue(new Error('network down'));
            mockAllItems.value = [mockAdaptedSet];

            // Act
            const wrapper = shallowMount(SetsOverviewPage, {global: {stubs: {FormField: false, TextInput: false}}});
            await flushPromises();

            // Assert
            const item = wrapper.findComponent({name: 'SetListItem'});
            expect(item.props('completionLoading')).toBe(false);
            expect(item.props('completionPercentage')).toBeNull();
        });
    });
});
