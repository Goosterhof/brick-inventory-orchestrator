import StorageOverviewPage from '@app/domains/storage/pages/StorageOverviewPage.vue';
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

vi.mock('@shared/components/EmptyState.vue', () => ({
    default: {name: 'EmptyState', template: '<span><slot /></span>', props: ['message']},
}));

vi.mock('@shared/components/ListItemButton.vue', () => ({
    default: {name: 'ListItemButton', template: '<div @click=\'$emit("click")\'><slot /></div>', props: ['variant']},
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

vi.mock('@app/domains/storage/components/StorageTreeNode.vue', async () => {
    const {defineComponent} = await import('vue');
    return {
        default: defineComponent({
            name: 'StorageTreeNode',
            props: ['option', 'options'],
            emits: ['select'],
            template:
                '<div flex="~ col" gap="2"><button @click="$emit(\'select\', option.id)"><p>{{ option.name }}</p><p v-if="option.description">{{ option.description }}</p><span v-if="option.childIds.length">storage.subLocationsCount</span><span v-if="option.row !== null && option.column !== null">storage.rowColumnLabel</span></button><div v-if="options.some(child => child.parentId === option.id)" m="l-8"><StorageTreeNode v-for="child in options.filter(child => child.parentId === option.id)" :key="child.id" :option="child" :options="options" @select="$emit(\'select\', $event)" /></div></div>',
        }),
    };
});

const {mockRetrieveAll, mockGoToRoute, mockAllItems, mockIsLoading} = await vi.hoisted(async () => {
    const {ref} = await import('vue');
    return {
        mockRetrieveAll: vi.fn<() => Promise<void>>(),
        mockGoToRoute: vi.fn<() => Promise<void>>(),
        mockAllItems: ref<unknown[]>([]),
        mockIsLoading: ref(false),
    };
});

vi.mock('@app/services', async () => {
    const {computed} = await import('vue');

    return createMockFamilyServices({
        familyAuthService: {isLoggedIn: {value: true}},
        familyRouterService: {goToRoute: mockGoToRoute},
        familyLoadingService: {isLoading: computed(() => mockIsLoading.value)},
    });
});

vi.mock('@app/stores', async () => {
    const {computed} = await import('vue');

    return createMockFamilyStores({
        storageOptionStoreModule: {
            getAll: computed(() => mockAllItems.value),
            retrieveAll: mockRetrieveAll,
            getById: vi.fn<() => unknown>(),
            getOrFailById: vi.fn<() => Promise<unknown>>(),
            generateNew: vi.fn<() => unknown>(),
        },
    });
});

const mockStorageOption = {
    id: 1,
    name: 'Lade A',
    description: 'Linkerla op plank 1',
    parentId: null,
    row: 1,
    column: 2,
    gridRows: null,
    gridColumns: null,
    childIds: [2],
};

const mockChildOption = {
    id: 2,
    name: 'Lade A - Vak 1',
    description: null,
    parentId: 1,
    row: null,
    column: null,
    gridRows: null,
    gridColumns: null,
    childIds: [],
};

const renderPage = () =>
    shallowMount(StorageOverviewPage, {global: {stubs: {FormField: false, TextInput: false, StorageTreeNode: false}}});

describe('StorageOverviewPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockAllItems.value = [];
        mockIsLoading.value = false;
        mockRetrieveAll.mockResolvedValue(undefined);
    });

    it('should render page title', async () => {
        // Arrange & Act
        const wrapper = renderPage();
        await flushPromises();

        // Assert
        expect(wrapper.findComponent({name: 'PageHeader'}).props('title')).toBe('storage.title');
    });

    it('should call retrieveAll on mount', async () => {
        // Arrange & Act
        renderPage();
        await flushPromises();

        // Assert
        expect(mockRetrieveAll).toHaveBeenCalled();
    });

    it('should render storage option cards when options exist', async () => {
        // Arrange
        mockAllItems.value = [mockStorageOption];

        // Act
        const wrapper = renderPage();
        await flushPromises();

        // Assert
        expect(wrapper.text()).toContain('Lade A');
        expect(wrapper.text()).toContain('Linkerla op plank 1');
        expect(wrapper.text()).toContain('storage.subLocationsCount');
        expect(wrapper.text()).toContain('storage.rowColumnLabel');
    });

    it('should show empty state when no storage options exist', async () => {
        // Arrange
        mockAllItems.value = [];

        // Act
        const wrapper = renderPage();
        await flushPromises();

        // Assert
        expect(wrapper.findComponent({name: 'EmptyState'}).props('message')).toBe('storage.noStorage');
    });

    it('should show loading state initially', () => {
        // Arrange
        mockIsLoading.value = true;

        // Act
        const wrapper = renderPage();

        // Assert
        expect(wrapper.text()).toContain('common.loading');
    });

    it('should navigate to add page when add button is clicked', async () => {
        // Arrange
        mockAllItems.value = [];
        const wrapper = renderPage();
        await flushPromises();

        // Act
        await wrapper.findComponent({name: 'PrimaryButton'}).trigger('click');
        await flushPromises();

        // Assert
        expect(mockGoToRoute).toHaveBeenCalledWith('storage-add');
    });

    it('should navigate to detail page when a storage card is clicked', async () => {
        // Arrange
        mockAllItems.value = [mockStorageOption];
        const wrapper = renderPage();
        await flushPromises();

        // Act
        await wrapper.findAll('button')[0]?.trigger('click');
        await flushPromises();

        // Assert
        expect(mockGoToRoute).toHaveBeenCalledWith('storage-detail', 1);
    });

    it('should not show sub-locations badge when no children', async () => {
        // Arrange
        const optionWithoutChildren = {...mockStorageOption, childIds: []};
        mockAllItems.value = [optionWithoutChildren];

        // Act
        const wrapper = renderPage();
        await flushPromises();

        // Assert
        expect(wrapper.text()).not.toContain('storage.subLocationsCount');
    });

    it('should not show row and column when null', async () => {
        // Arrange
        const optionWithoutGrid = {...mockStorageOption, row: null, column: null};
        mockAllItems.value = [optionWithoutGrid];

        // Act
        const wrapper = renderPage();
        await flushPromises();

        // Assert
        expect(wrapper.text()).not.toContain('storage.rowColumnLabel');
    });

    it('should not show description when null', async () => {
        // Arrange
        const optionWithoutDescription = {...mockStorageOption, description: null};
        mockAllItems.value = [optionWithoutDescription];

        // Act
        const wrapper = renderPage();
        await flushPromises();

        // Assert
        expect(wrapper.text()).not.toContain('Linkerla op plank 1');
    });

    describe('tree view', () => {
        it('should show children indented under parent', async () => {
            // Arrange
            mockAllItems.value = [mockStorageOption, mockChildOption];

            // Act
            const wrapper = renderPage();
            await flushPromises();

            // Assert
            expect(wrapper.text()).toContain('Lade A');
            expect(wrapper.text()).toContain('Lade A - Vak 1');
            const listItems = wrapper.findAll('button').filter((button) => button.text().includes('Lade'));
            expect(listItems).toHaveLength(2);
        });

        it('should not show children at top level', async () => {
            // Arrange
            mockAllItems.value = [mockStorageOption, mockChildOption];

            // Act
            const wrapper = renderPage();
            await flushPromises();

            // Assert — only 1 top-level group, child is nested
            const topLevelDivs = wrapper.findAll("[m='l-8']");
            expect(topLevelDivs).toHaveLength(1);
        });
    });

    describe('search', () => {
        const mockStorageOptionB = {
            id: 3,
            name: 'Lade B',
            description: 'Rechterla op plank 1',
            parentId: null,
            row: 1,
            column: 3,
            gridRows: null,
            gridColumns: null,
            childIds: [],
        };

        it('should filter storage by name', async () => {
            // Arrange
            mockAllItems.value = [mockStorageOption, mockStorageOptionB];
            const wrapper = renderPage();
            await flushPromises();

            // Act
            await wrapper.get('input[type="search"]').setValue('Lade B');
            await flushPromises();

            // Assert
            expect(wrapper.text()).toContain('Lade B');
            expect(wrapper.text()).not.toContain('Lade A');
        });

        it('should filter storage by description', async () => {
            // Arrange
            mockAllItems.value = [mockStorageOption, mockStorageOptionB];
            const wrapper = renderPage();
            await flushPromises();

            // Act
            await wrapper.get('input[type="search"]').setValue('Rechterla');
            await flushPromises();

            // Assert
            expect(wrapper.text()).toContain('Lade B');
            expect(wrapper.text()).not.toContain('Lade A');
        });

        it('should ignore case and surrounding spaces in the search', async () => {
            // Arrange
            mockAllItems.value = [mockStorageOption, mockStorageOptionB];
            const wrapper = renderPage();
            await flushPromises();

            // Act & Assert — by name
            await wrapper.get('input[type="search"]').setValue('  LADE b ');
            expect(wrapper.findAllComponents({name: 'ListItemButton'}).map((item) => item.text())).toStrictEqual([
                'Lade BRechterla op plank 1',
            ]);

            // Act & Assert — by description
            await wrapper.get('input[type="search"]').setValue('linkerLA');
            expect(wrapper.findAllComponents({name: 'ListItemButton'}).map((item) => item.text())).toStrictEqual([
                'Lade ALinkerla op plank 1',
            ]);
        });

        it('should list a matching child on its own and open it when clicked', async () => {
            // Arrange — the parent matches as well; both are flat results
            mockAllItems.value = [mockStorageOption, mockChildOption, mockStorageOptionB];
            const wrapper = renderPage();
            await flushPromises();
            await wrapper.get('input[type="search"]').setValue('Lade A');
            const results = wrapper.findAllComponents({name: 'ListItemButton'});
            expect(results).toHaveLength(2);
            expect(wrapper.findComponent({name: 'StorageTreeNode'}).exists()).toBe(false);

            // Act
            await results[1]?.trigger('click');
            await flushPromises();

            // Assert
            expect(mockGoToRoute).toHaveBeenCalledExactlyOnceWith('storage-detail', 2);
        });

        it('should show the tree again when the search holds only spaces', async () => {
            // Arrange
            mockAllItems.value = [mockStorageOption, mockStorageOptionB];
            const wrapper = renderPage();
            await flushPromises();
            await wrapper.get('input[type="search"]').setValue('Lade B');

            // Act
            await wrapper.get('input[type="search"]').setValue('   ');

            // Assert
            expect(wrapper.findAllComponents({name: 'StorageTreeNode'})).toHaveLength(2);
        });

        it('should show the grid size of a result only when both dimensions are set', async () => {
            // Arrange
            mockAllItems.value = [
                {...mockStorageOption, gridRows: 4, gridColumns: 6},
                {...mockStorageOptionB, gridRows: 4, gridColumns: null},
                {...mockStorageOptionB, id: 4, gridRows: null, gridColumns: 6},
            ];
            const wrapper = renderPage();
            await flushPromises();

            // Act
            await wrapper.get('input[type="search"]').setValue('Lade');

            // Assert
            const results = wrapper.findAllComponents({name: 'ListItemButton'});
            expect(results.map((item) => item.text().includes('storage.gridDimensions'))).toStrictEqual([
                true,
                false,
                false,
            ]);
        });

        it('should show no results when search matches nothing', async () => {
            // Arrange
            mockAllItems.value = [mockStorageOption];
            const wrapper = renderPage();
            await flushPromises();

            // Act
            await wrapper.get('input[type="search"]').setValue('nonexistent');
            await flushPromises();

            // Assert
            const emptyStates = wrapper.findAllComponents({name: 'EmptyState'});
            const noResults = emptyStates.find((e) => e.props('message') === 'common.noResults');
            expect(noResults?.exists()).toBe(true);
        });
    });
});
