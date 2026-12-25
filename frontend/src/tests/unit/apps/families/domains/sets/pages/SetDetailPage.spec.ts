import type {ComponentPublicInstance} from 'vue';

import SetDetailPage from '@app/domains/sets/pages/SetDetailPage.vue';
import {EntryNotFoundError} from '@script-development/fs-adapter-store';
import {flushPromises, shallowMount} from '@vue/test-utils';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {ref} from 'vue';

const {createMockAxios, createMockFsHelpers, createMockStringTs, createMockFamilyServices, createMockFamilyStores} =
    await vi.hoisted(() => import('../../../../../../helpers'));

vi.mock('axios', () => createMockAxios());
vi.mock('string-ts', () => createMockStringTs());
vi.mock('@script-development/fs-helpers', () => createMockFsHelpers());

vi.mock('@phosphor-icons/vue', () => ({PhX: {template: '<i />'}}));

vi.mock('@shared/components/BackButton.vue', () => ({
    default: {name: 'BackButton', emits: ['click'], template: '<button><slot /></button>'},
}));
vi.mock('@shared/components/LoadingState.vue', () => ({default: {name: 'LoadingState', template: '<div />'}}));
vi.mock('@shared/components/PartListItem.vue', () => ({
    default: {
        name: 'PartListItem',
        props: {
            spare: Boolean,
            name: String,
            partNum: String,
            quantity: Number,
            colorRgb: String,
            colorName: String,
            imageUrl: String,
        },
        template: '<button><slot /></button>',
    },
}));
vi.mock('@shared/components/PrimaryButton.vue', () => ({
    default: {name: 'PrimaryButton', template: '<button><slot /></button>'},
}));

const BackButton = {name: 'BackButton'};
const LoadingState = {name: 'LoadingState'};
const PartListItem = {name: 'PartListItem'};
const PrimaryButton = {name: 'PrimaryButton'};

vi.mock('@app/modals/PlacePartModal.vue', () => ({
    default: {
        name: 'PlacePartModal',
        template: '<div />',
        props: [
            'open',
            'partIdentity',
            'defaultQuantity',
            'maxQuantity',
            'neededBySetNums',
            'existingLocations',
            'title',
        ],
    },
}));

const {mockGetOrFailById, mockGetRequest, mockGoToRoute, mockCurrentRouteId, mockPatch, mockRetrieveAll} = vi.hoisted(
    () => ({
        mockGetOrFailById: vi.fn<() => Promise<unknown>>(),
        mockGetRequest: vi.fn<() => Promise<unknown>>(),
        mockGoToRoute: vi.fn<() => Promise<void>>(),
        mockCurrentRouteId: {value: 42},
        mockPatch: vi.fn<() => Promise<unknown>>(),
        mockRetrieveAll: vi.fn<() => Promise<void>>(),
    }),
);

vi.mock('@app/services', () =>
    createMockFamilyServices({
        familyHttpService: {getRequest: mockGetRequest},
        familyAuthService: {isLoggedIn: {value: true}},
        familyRouterService: {goToRoute: mockGoToRoute, currentRouteId: mockCurrentRouteId},
        familyLoadingService: {isLoading: {value: false}},
    }),
);
vi.mock('@app/stores', () =>
    createMockFamilyStores({
        familySetStoreModule: {
            getAll: {value: []},
            retrieveAll: mockRetrieveAll,
            getById: vi.fn<() => unknown>(),
            getOrFailById: mockGetOrFailById,
            generateNew: vi.fn<() => unknown>(),
        },
    }),
);

const createMockAdapted = (
    overrides?: Partial<{status: string; purchaseDate: string | null; notes: string | null}>,
) => ({
    id: 42,
    setId: 10,
    setNum: '75192-1',
    quantity: 2,
    status: overrides?.status ?? ('built' as const),
    purchaseDate: overrides?.purchaseDate !== undefined ? overrides.purchaseDate : '2024-01-15',
    notes: overrides?.notes !== undefined ? overrides.notes : 'Birthday gift',
    set: {
        id: 10,
        setNum: '75192-1',
        name: 'Millennium Falcon',
        year: 2017,
        theme: {id: 158, name: 'Star Wars', parentId: null},
        numParts: 7541,
        imageUrl: 'https://example.com/75192.jpg',
    },
    mutable: ref({
        setId: 10,
        setNum: '75192-1',
        quantity: 2,
        status: overrides?.status ?? ('built' as const),
        purchaseDate: overrides?.purchaseDate !== undefined ? overrides.purchaseDate : '2024-01-15',
        notes: overrides?.notes !== undefined ? overrides.notes : 'Birthday gift',
    }),
    reset: vi.fn<() => void>(),
    update: vi.fn<() => Promise<void>>(),
    patch: mockPatch,
    delete: vi.fn<() => Promise<void>>(),
});

const mockSetWithPartsResponse = {
    id: 10,
    setNum: '75192-1',
    name: 'Millennium Falcon',
    year: 2017,
    theme: {id: 158, name: 'Star Wars', parentId: null},
    numParts: 7541,
    imageUrl: 'https://example.com/75192.jpg',
    parts: [
        {
            id: 1,
            quantity: 10,
            isSpare: false,
            elementId: '300101',
            part: {
                id: 10,
                partNum: '3001',
                name: 'Brick 2 x 4',
                category: null,
                imageUrl: 'https://example.com/3001.jpg',
            },
            color: {id: 1, name: 'Red', rgb: 'CC0000', isTransparent: false},
        },
        {
            id: 2,
            quantity: 2,
            isSpare: true,
            elementId: '300226',
            part: {id: 20, partNum: '3002', name: 'Brick 2 x 3', category: null, imageUrl: null},
            color: {id: 5, name: 'Blue', rgb: '0000CC', isTransparent: false},
        },
    ],
};

const mountLoadedPage = async (adapted: Record<string, unknown> = createMockAdapted()) => {
    mockGetOrFailById.mockResolvedValue(adapted);
    const wrapper = shallowMount(SetDetailPage);
    await flushPromises();
    return wrapper;
};

type PageWrapper = Awaited<ReturnType<typeof mountLoadedPage>>;

const findPrimaryButton = (wrapper: PageWrapper, label: string) =>
    wrapper.findAllComponents(PrimaryButton).find((btn) => btn.text() === label);

const clickLoadParts = async (wrapper: PageWrapper) => {
    await findPrimaryButton(wrapper, 'sets.loadParts')?.trigger('click');
    await flushPromises();
};

const mountPageWithParts = async (parts: unknown[], storageEntries: unknown[]) => {
    mockGetRequest
        .mockResolvedValueOnce({data: {...mockSetWithPartsResponse, parts}})
        .mockResolvedValueOnce({data: {entries: storageEntries}});
    const wrapper = await mountLoadedPage();
    await clickLoadParts(wrapper);
    return wrapper;
};

const missingToggle = (wrapper: PageWrapper) =>
    wrapper.findAll('button').find((btn) => btn.text().includes('sets.missingBricks'));

describe('SetDetailPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockCurrentRouteId.value = 42;
    });

    it('should fetch set by route id on mount', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());

        // Act
        shallowMount(SetDetailPage);
        await flushPromises();

        // Assert
        expect(mockGetOrFailById).toHaveBeenCalledWith(42);
    });

    it('should render set details', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());

        // Act
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Assert
        expect(wrapper.text()).toContain('Millennium Falcon');
        expect(wrapper.text()).toContain('75192-1');
        expect(wrapper.text()).toContain('2017');
        expect(wrapper.text()).toContain('Star Wars');
        expect(wrapper.text()).toContain('7541');
        expect(wrapper.text()).toContain('2x');
        expect(wrapper.text()).toContain('sets.built');
        expect(wrapper.text()).toContain('2024-01-15');
        expect(wrapper.text()).toContain('Birthday gift');
    });

    it('should render set image when available', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());

        // Act
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Assert
        const img = wrapper.find('img');
        expect(img.exists()).toBe(true);
        expect(img.attributes('src')).toBe('https://example.com/75192.jpg');
        expect(img.attributes('alt')).toBe('Millennium Falcon');
    });

    it('should show loading state initially', () => {
        // Arrange
        mockGetOrFailById.mockReturnValue(new Promise(() => {}));

        // Act
        const wrapper = shallowMount(SetDetailPage);

        // Assert
        expect(wrapper.findComponent(LoadingState).exists()).toBe(true);
    });

    it('should navigate to edit page when edit button is clicked', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Act
        const buttons = wrapper.findAllComponents(PrimaryButton);
        const editButton = buttons.find((btn) => btn.text().includes('sets.edit'));
        await editButton?.trigger('click');
        await flushPromises();

        // Assert
        expect(mockGoToRoute).toHaveBeenCalledWith('sets-edit', 42);
    });

    it('should navigate back to overview when back button is clicked', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Act
        (wrapper.findComponent(BackButton).vm as ComponentPublicInstance).$emit('click');
        await flushPromises();

        // Assert
        expect(mockGoToRoute).toHaveBeenCalledWith('sets');
    });

    it('should not show purchase date when null', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted({purchaseDate: null}));

        // Act
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Assert
        expect(wrapper.text()).not.toContain('2024-01-15');
    });

    it('should not show notes when null', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted({notes: null}));

        // Act
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Assert
        expect(wrapper.text()).not.toContain('Birthday gift');
    });

    it('should render status buttons with current status highlighted', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());

        // Act
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Assert — mockAdapted has status "built"
        const statusButtons = wrapper.findAll('button');
        expect(statusButtons.map((btn) => btn.text())).toStrictEqual([
            'sets.sealed',
            'sets.inProgress',
            'sets.built',
            'sets.inStorage',
            'sets.incomplete',
        ]);
        const highlighted = statusButtons.filter((btn) => btn.attributes('bg') === 'yellow-300');
        expect(highlighted.map((btn) => btn.text())).toStrictEqual(['sets.built']);
        expect(statusButtons.every((btn) => btn.attributes('disabled') === undefined)).toBe(true);
    });

    it.each([
        {label: 'sets.sealed', status: 'sealed'},
        {label: 'sets.inProgress', status: 'in_progress'},
        {label: 'sets.inStorage', status: 'in_storage'},
        {label: 'sets.incomplete', status: 'incomplete'},
    ])('should update the status to $status when its button is clicked', async ({label, status}) => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockPatch.mockResolvedValue({});
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Act
        const statusButton = wrapper.findAll('button').find((btn) => btn.text() === label);
        await statusButton?.trigger('click');
        await flushPromises();

        // Assert
        expect(mockPatch).toHaveBeenCalledExactlyOnceWith({status});
    });

    it('should not call API when clicking the current status', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Act — mockAdapted has status "built"
        const builtButton = wrapper.findAll('button').find((btn) => btn.text() === 'sets.built');
        await builtButton?.trigger('click');
        await flushPromises();

        // Assert
        expect(mockPatch).not.toHaveBeenCalled();
    });

    it('should show load parts button initially', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());

        // Act
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Assert
        const buttons = wrapper.findAllComponents(PrimaryButton);
        const loadPartsButton = buttons.find((btn) => btn.text().includes('sets.loadParts'));
        expect(loadPartsButton?.exists()).toBe(true);
        expect(loadPartsButton?.attributes('disabled')).toBe('false');
        expect(wrapper.findComponent(LoadingState).exists()).toBe(false);
        expect(wrapper.findComponent({name: 'PlacePartModal'}).exists()).toBe(false);
    });

    it('should fetch and display parts when load parts button is clicked', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockGetRequest
            .mockResolvedValueOnce({data: mockSetWithPartsResponse})
            .mockResolvedValueOnce({data: {entries: []}});
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Act
        const buttons = wrapper.findAllComponents(PrimaryButton);
        const loadPartsButton = buttons.find((btn) => btn.text().includes('sets.loadParts'));
        await loadPartsButton?.trigger('click');
        await flushPromises();

        // Assert
        expect(mockGetRequest).toHaveBeenCalledWith('/sets/75192-1/parts');
        expect(wrapper.text()).toContain('sets.parts');
        expect(wrapper.text()).toContain('(1)');
        const parts = wrapper.findAllComponents(PartListItem);
        const regularPart = parts.find((p) => !p.props('spare'));
        expect(regularPart?.props('name')).toBe('Brick 2 x 4');
        expect(regularPart?.props('partNum')).toBe('3001');
        expect(regularPart?.props('quantity')).toBe(10);
    });

    it('should show the parts error in ink on its static red-light block when the parts request fails', async () => {
        // Arrange — brick-red-light does not follow the theme, so the dark theme's light page text would vanish on it
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockGetRequest.mockRejectedValueOnce(new Error('boom'));
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Act
        const loadPartsButton = wrapper
            .findAllComponents(PrimaryButton)
            .find((btn) => btn.text().includes('sets.loadParts'));
        await loadPartsButton?.trigger('click');
        await flushPromises();

        // Assert
        const message = wrapper.get('[data-testid="parts-error"] p');
        expect(message.text()).toBe('sets.syncFailed');
        expect(message.attributes('text')).toBe('brick-ink');
    });

    it('should display spare parts in separate section', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockGetRequest
            .mockResolvedValueOnce({data: mockSetWithPartsResponse})
            .mockResolvedValueOnce({data: {entries: []}});
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Act
        const buttons = wrapper.findAllComponents(PrimaryButton);
        const loadPartsButton = buttons.find((btn) => btn.text().includes('sets.loadParts'));
        await loadPartsButton?.trigger('click');
        await flushPromises();

        // Assert
        expect(wrapper.text()).toContain('sets.spareParts');
        expect(wrapper.text()).toContain('(1)');
        const parts = wrapper.findAllComponents(PartListItem);
        const sparePart = parts.find((p) => p.props('spare'));
        expect(sparePart?.props('name')).toBe('Brick 2 x 3');
        expect(sparePart?.props('quantity')).toBe(2);
    });

    it('should hide load parts button after parts are loaded', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockGetRequest
            .mockResolvedValueOnce({data: mockSetWithPartsResponse})
            .mockResolvedValueOnce({data: {entries: []}});
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Act
        const buttons = wrapper.findAllComponents(PrimaryButton);
        const loadPartsButton = buttons.find((btn) => btn.text().includes('sets.loadParts'));
        await loadPartsButton?.trigger('click');
        await flushPromises();

        // Assert
        const buttonsAfter = wrapper.findAllComponents(PrimaryButton);
        const loadPartsButtonAfter = buttonsAfter.find((btn) => btn.text().includes('sets.loadParts'));
        expect(loadPartsButtonAfter).toBeUndefined();
    });

    it('should render color swatches for parts', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockGetRequest
            .mockResolvedValueOnce({data: mockSetWithPartsResponse})
            .mockResolvedValueOnce({data: {entries: []}});
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Act
        const buttons = wrapper.findAllComponents(PrimaryButton);
        const loadPartsButton = buttons.find((btn) => btn.text().includes('sets.loadParts'));
        await loadPartsButton?.trigger('click');
        await flushPromises();

        // Assert
        const parts = wrapper.findAllComponents(PartListItem);
        expect(parts[0]?.props('colorRgb')).toBe('CC0000');
        expect(parts[0]?.props('colorName')).toBe('Red');
    });

    it('should render part images when available', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockGetRequest
            .mockResolvedValueOnce({data: mockSetWithPartsResponse})
            .mockResolvedValueOnce({data: {entries: []}});
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Act
        const buttons = wrapper.findAllComponents(PrimaryButton);
        const loadPartsButton = buttons.find((btn) => btn.text().includes('sets.loadParts'));
        await loadPartsButton?.trigger('click');
        await flushPromises();

        // Assert
        const parts = wrapper.findAllComponents(PartListItem);
        expect(parts[0]?.props('imageUrl')).toBe('https://example.com/3001.jpg');
    });

    it('should fetch storage map after loading parts', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockGetRequest
            .mockResolvedValueOnce({data: mockSetWithPartsResponse})
            .mockResolvedValueOnce({data: {entries: []}});
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Act
        const buttons = wrapper.findAllComponents(PrimaryButton);
        const loadPartsButton = buttons.find((btn) => btn.text().includes('sets.loadParts'));
        await loadPartsButton?.trigger('click');
        await flushPromises();

        // Assert
        expect(mockGetRequest).toHaveBeenCalledWith('/sets/75192-1/storage-map');
    });

    it('should display storage location badges on parts', async () => {
        // Arrange
        const storageMapData = {
            entries: [{partId: 10, colorId: 1, storageOptionId: 5, storageOptionName: 'Drawer A', quantity: 8}],
        };
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockGetRequest
            .mockResolvedValueOnce({data: mockSetWithPartsResponse})
            .mockResolvedValueOnce({data: storageMapData});
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Act
        const buttons = wrapper.findAllComponents(PrimaryButton);
        const loadPartsButton = buttons.find((btn) => btn.text().includes('sets.loadParts'));
        await loadPartsButton?.trigger('click');
        await flushPromises();

        // Assert
        expect(wrapper.text()).toContain('Drawer A (8x)');
    });

    it('should not display storage badges when no storage map data', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockGetRequest
            .mockResolvedValueOnce({data: mockSetWithPartsResponse})
            .mockResolvedValueOnce({data: {entries: []}});
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Act
        const buttons = wrapper.findAllComponents(PrimaryButton);
        const loadPartsButton = buttons.find((btn) => btn.text().includes('sets.loadParts'));
        await loadPartsButton?.trigger('click');
        await flushPromises();

        // Assert
        expect(wrapper.text()).not.toContain('Drawer');
    });

    it('should display every storage location when multiple entries map to one part', async () => {
        // Arrange
        const storageMapData = {
            entries: [
                {partId: 10, colorId: 1, storageOptionId: 5, storageOptionName: 'Drawer A', quantity: 4},
                {partId: 10, colorId: 1, storageOptionId: 6, storageOptionName: 'Drawer B', quantity: 6},
            ],
        };
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockGetRequest
            .mockResolvedValueOnce({data: mockSetWithPartsResponse})
            .mockResolvedValueOnce({data: storageMapData});
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Act
        const buttons = wrapper.findAllComponents(PrimaryButton);
        const loadPartsButton = buttons.find((btn) => btn.text().includes('sets.loadParts'));
        await loadPartsButton?.trigger('click');
        await flushPromises();

        // Assert
        expect(wrapper.text()).toContain('Drawer A (4x)');
        expect(wrapper.text()).toContain('Drawer B (6x)');
    });

    it('should fall back to empty storage map when the request fails', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockGetRequest.mockResolvedValueOnce({data: mockSetWithPartsResponse}).mockRejectedValueOnce(new Error('boom'));
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Act
        const buttons = wrapper.findAllComponents(PrimaryButton);
        const loadPartsButton = buttons.find((btn) => btn.text().includes('sets.loadParts'));
        await loadPartsButton?.trigger('click');
        await flushPromises();

        // Assert — no badges, no build check, but the page still rendered the parts list
        expect(wrapper.text()).not.toContain('Drawer');
        expect(wrapper.text()).not.toContain('sets.buildCheck');
        const parts = wrapper.findAllComponents(PartListItem);
        const regularPart = parts.find((p) => !p.props('spare'));
        expect(regularPart?.props('name')).toBe('Brick 2 x 4');
    });

    it('should show build check when all parts are available', async () => {
        // Arrange
        const storageMapData = {
            entries: [{partId: 10, colorId: 1, storageOptionId: 5, storageOptionName: 'Drawer A', quantity: 10}],
        };
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockGetRequest
            .mockResolvedValueOnce({data: mockSetWithPartsResponse})
            .mockResolvedValueOnce({data: storageMapData});
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Act
        const buttons = wrapper.findAllComponents(PrimaryButton);
        const loadPartsButton = buttons.find((btn) => btn.text().includes('sets.loadParts'));
        await loadPartsButton?.trigger('click');
        await flushPromises();

        // Assert
        expect(wrapper.text()).toContain('sets.buildCheck');
        expect(wrapper.text()).toContain('sets.readyToBuild');
        expect(wrapper.text()).toContain('1/1');
        expect(wrapper.text()).toContain('10/10');
    });

    it('should show missing parts when not all available', async () => {
        // Arrange
        const storageMapData = {
            entries: [{partId: 10, colorId: 1, storageOptionId: 5, storageOptionName: 'Drawer A', quantity: 3}],
        };
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockGetRequest
            .mockResolvedValueOnce({data: mockSetWithPartsResponse})
            .mockResolvedValueOnce({data: storageMapData});
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Act
        const buttons = wrapper.findAllComponents(PrimaryButton);
        const loadPartsButton = buttons.find((btn) => btn.text().includes('sets.loadParts'));
        await loadPartsButton?.trigger('click');
        await flushPromises();

        // Assert
        expect(wrapper.text()).toContain('sets.notReadyToBuild');
        expect(wrapper.text()).toContain('0/1');
        expect(wrapper.text()).toContain('3/10');
    });

    it('should not show build check when no storage map data', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockGetRequest
            .mockResolvedValueOnce({data: mockSetWithPartsResponse})
            .mockResolvedValueOnce({data: {entries: []}});
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();

        // Act
        const buttons = wrapper.findAllComponents(PrimaryButton);
        const loadPartsButton = buttons.find((btn) => btn.text().includes('sets.loadParts'));
        await loadPartsButton?.trigger('click');
        await flushPromises();

        // Assert
        expect(wrapper.text()).not.toContain('sets.buildCheck');
    });

    it('should open the place modal with the migrated part identity when a part is clicked', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockGetRequest
            .mockResolvedValueOnce({data: mockSetWithPartsResponse})
            .mockResolvedValueOnce({data: {entries: []}});
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();
        const primaryButtons = wrapper.findAllComponents(PrimaryButton);
        const loadPartsButton = primaryButtons.find((btn) => btn.text().includes('sets.loadParts'));
        await loadPartsButton?.trigger('click');
        await flushPromises();

        // Act
        const partListItems = wrapper.findAllComponents(PartListItem);
        await partListItems[0]?.trigger('click');
        await flushPromises();

        // Assert
        const modal = wrapper.findComponent({name: 'PlacePartModal'});
        expect(modal.exists()).toBe(true);
        expect(modal.props('open')).toBe(true);
        expect(modal.props('partIdentity')).toStrictEqual({
            partId: 10,
            partNum: '3001',
            partName: 'Brick 2 x 4',
            colorId: 1,
            colorName: 'Red',
            colorHex: 'CC0000',
            partImageUrl: 'https://example.com/3001.jpg',
        });
        expect(modal.props('title')).toBe('sets.assignPartTitle');
        expect(modal.props('defaultQuantity')).toBe(10);
    });

    it('should close the place modal on close event', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockGetRequest
            .mockResolvedValueOnce({data: mockSetWithPartsResponse})
            .mockResolvedValueOnce({data: {entries: []}});
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();
        const primaryButtons = wrapper.findAllComponents(PrimaryButton);
        const loadPartsButton = primaryButtons.find((btn) => btn.text().includes('sets.loadParts'));
        await loadPartsButton?.trigger('click');
        await flushPromises();
        const partListItems = wrapper.findAllComponents(PartListItem);
        await partListItems[0]?.trigger('click');
        await flushPromises();

        // Act
        (wrapper.findComponent({name: 'PlacePartModal'}).vm as ComponentPublicInstance).$emit('close');
        await flushPromises();

        // Assert
        expect(wrapper.findComponent({name: 'PlacePartModal'}).exists()).toBe(false);
    });

    it('should refetch parts after a successful placement', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockGetRequest
            .mockResolvedValueOnce({data: mockSetWithPartsResponse})
            .mockResolvedValueOnce({data: {entries: []}})
            .mockResolvedValueOnce({data: mockSetWithPartsResponse})
            .mockResolvedValueOnce({data: {entries: []}});
        const wrapper = shallowMount(SetDetailPage);
        await flushPromises();
        const primaryButtons = wrapper.findAllComponents(PrimaryButton);
        const loadPartsButton = primaryButtons.find((btn) => btn.text().includes('sets.loadParts'));
        await loadPartsButton?.trigger('click');
        await flushPromises();
        const partListItems = wrapper.findAllComponents(PartListItem);
        await partListItems[0]?.trigger('click');
        await flushPromises();
        mockGetRequest.mockClear();

        // Act
        (wrapper.findComponent({name: 'PlacePartModal'}).vm as ComponentPublicInstance).$emit('assigned');
        await flushPromises();

        // Assert — modal closes, and the parts and their storage are read again
        expect(wrapper.findComponent({name: 'PlacePartModal'}).exists()).toBe(false);
        expect(mockGetRequest.mock.calls).toStrictEqual([['/sets/75192-1/parts'], ['/sets/75192-1/storage-map']]);
    });

    it('should call retrieveAll when store is empty on direct navigation (EntryNotFoundError path)', async () => {
        // Arrange
        mockGetOrFailById
            .mockRejectedValueOnce(new EntryNotFoundError('FamilySet', 42))
            .mockResolvedValueOnce(createMockAdapted());
        mockRetrieveAll.mockResolvedValue(undefined);

        // Act
        shallowMount(SetDetailPage);
        await flushPromises();

        // Assert
        expect(mockRetrieveAll).toHaveBeenCalledOnce();
        expect(mockGetOrFailById).toHaveBeenCalledTimes(2);
    });

    it('should re-throw non-EntryNotFoundError from getOrFailById on mount', async () => {
        // Arrange
        const unexpectedError = new Error('Unexpected error');
        mockGetOrFailById.mockRejectedValue(unexpectedError);

        // Act
        const errorHandler = vi.fn<(err: unknown, instance: unknown, info: string) => void>();
        const wrapper = shallowMount(SetDetailPage);
        wrapper.vm.$.appContext.config.errorHandler = errorHandler;
        await flushPromises();

        // Assert
        expect(errorHandler).toHaveBeenCalled();
        expect(errorHandler.mock.calls[0]?.[0]).toBe(unexpectedError);
        expect(mockRetrieveAll).not.toHaveBeenCalled();
    });

    it('should show placeholders for the details a set does not have', async () => {
        // Arrange
        const adapted = createMockAdapted();
        const sparseSet = {...adapted.set, year: null, theme: null, imageUrl: null};

        // Act
        const wrapper = await mountLoadedPage({...adapted, set: sparseSet});

        // Assert
        expect(wrapper.find('img').exists()).toBe(false);
        expect(wrapper.text()).toContain('common.noImage');
        expect(wrapper.text()).toContain('sets.year:sets.unknown');
        expect(wrapper.text()).toContain('sets.theme:sets.unknown');
        expect(wrapper.text()).toContain('sets.numParts:7541');
    });

    it('should show and load a set by its own number when it carries no nested set', async () => {
        // Arrange
        mockGetRequest.mockResolvedValue({data: {...mockSetWithPartsResponse, entries: []}});
        const wrapper = await mountLoadedPage({...createMockAdapted(), setNum: '10179-1', set: undefined});

        // Act
        await clickLoadParts(wrapper);

        // Assert
        expect(wrapper.get('h1').text()).toBe('10179-1');
        expect(wrapper.get('h1 + p').text()).toBe('10179-1');
        expect(wrapper.text()).toContain('sets.numParts:sets.unknown');
        const requestsForOneLoad = [['/sets/10179-1/parts'], ['/sets/10179-1/storage-map']];
        expect(mockGetRequest.mock.calls).toStrictEqual(requestsForOneLoad);

        // Act & Assert — placing a part reads the same set again
        await wrapper.findComponent(PartListItem).trigger('click');
        (wrapper.findComponent({name: 'PlacePartModal'}).vm as ComponentPublicInstance).$emit('assigned');
        await flushPromises();
        expect(mockGetRequest.mock.calls).toStrictEqual([...requestsForOneLoad, ...requestsForOneLoad]);
    });

    it('should block the status buttons while an update runs and release them when it fails', async () => {
        // Arrange
        let rejectPatch: ((reason: Error) => void) | undefined;
        mockPatch.mockReturnValue(
            new Promise((_resolve, reject) => {
                rejectPatch = reject;
            }),
        );
        const wrapper = await mountLoadedPage();
        const errorHandler = vi.fn<(err: unknown, instance: unknown, info: string) => void>();
        wrapper.vm.$.appContext.config.errorHandler = errorHandler;
        const sealedButton = wrapper.findAll('button').find((btn) => btn.text() === 'sets.sealed');

        // Act & Assert — running
        await sealedButton?.trigger('click');
        expect(sealedButton?.attributes('disabled')).toBeDefined();

        // Act & Assert — failed
        rejectPatch?.(new Error('boom'));
        await flushPromises();
        expect(sealedButton?.attributes('disabled')).toBeUndefined();
        expect(errorHandler).toHaveBeenCalledOnce();
    });

    describe('wishlist set', () => {
        it('should offer to add the set to the collection instead of a status or its parts', async () => {
            // Arrange & Act
            const wrapper = await mountLoadedPage(createMockAdapted({status: 'wishlist'}));

            // Assert
            expect(findPrimaryButton(wrapper, 'sets.addToCollection')?.exists()).toBe(true);
            expect(findPrimaryButton(wrapper, 'sets.loadParts')).toBeUndefined();
            expect(wrapper.text()).not.toContain('sets.sealed');
        });

        it('should add the set to the collection as sealed', async () => {
            // Arrange
            mockPatch.mockResolvedValue({});
            const wrapper = await mountLoadedPage(createMockAdapted({status: 'wishlist'}));

            // Act
            await findPrimaryButton(wrapper, 'sets.addToCollection')?.trigger('click');
            await flushPromises();

            // Assert
            expect(mockPatch).toHaveBeenCalledExactlyOnceWith({status: 'sealed'});
        });
    });

    it('should drop the known storage when reading it again fails', async () => {
        // Arrange
        const storedBrick = {partId: 10, colorId: 1, storageOptionId: 5, storageOptionName: 'Drawer A', quantity: 3};
        const wrapper = await mountPageWithParts(mockSetWithPartsResponse.parts, [storedBrick]);
        expect(wrapper.text()).toContain('Drawer A');
        mockGetRequest.mockResolvedValueOnce({data: mockSetWithPartsResponse}).mockRejectedValueOnce(new Error('boom'));

        // Act
        await wrapper.findComponent(PartListItem).trigger('click');
        (wrapper.findComponent({name: 'PlacePartModal'}).vm as ComponentPublicInstance).$emit('assigned');
        await flushPromises();

        // Assert
        expect(wrapper.findAllComponents(PartListItem)).toHaveLength(2);
        expect(wrapper.text()).not.toContain('Drawer A');
        expect(wrapper.text()).not.toContain('sets.buildCheck');
    });

    describe('parts still syncing', () => {
        const pendingResponse = {data: {setNum: '75192-1', status: 'pending', message: 'queued'}};
        const inProgressResponse = {data: {setNum: '75192-1', status: 'in_progress', message: 'running'}};

        beforeEach(() => {
            vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']});
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it('should ask again every two seconds until the parts arrive', async () => {
            // Arrange
            mockGetRequest
                .mockResolvedValueOnce(pendingResponse)
                .mockResolvedValueOnce(inProgressResponse)
                .mockResolvedValueOnce({data: mockSetWithPartsResponse})
                .mockResolvedValueOnce({data: {entries: []}});
            const wrapper = await mountLoadedPage();

            // Act & Assert — the first answer is pending
            await findPrimaryButton(wrapper, 'sets.loadParts')?.trigger('click');
            await vi.advanceTimersByTimeAsync(0);
            expect(wrapper.findComponent(LoadingState).attributes('message')).toBe('sets.syncingParts');
            expect(findPrimaryButton(wrapper, 'sets.loadParts')?.attributes('disabled')).toBeDefined();

            // Act & Assert — nothing is asked before the interval has passed
            await vi.advanceTimersByTimeAsync(1999);
            expect(mockGetRequest).toHaveBeenCalledOnce();
            await vi.advanceTimersByTimeAsync(1);
            expect(mockGetRequest).toHaveBeenCalledTimes(2);
            expect(wrapper.findComponent(LoadingState).exists()).toBe(true);

            // Act & Assert — the parts have arrived
            await vi.advanceTimersByTimeAsync(2000);
            expect(mockGetRequest.mock.calls).toStrictEqual([
                ['/sets/75192-1/parts'],
                ['/sets/75192-1/parts'],
                ['/sets/75192-1/parts'],
                ['/sets/75192-1/storage-map'],
            ]);
            expect(wrapper.findComponent(LoadingState).exists()).toBe(false);
            expect(wrapper.findAllComponents(PartListItem)).toHaveLength(2);
        });

        it('should stop with an error after fifteen pending answers, and let the user try again', async () => {
            // Arrange
            mockGetRequest.mockResolvedValue(pendingResponse);
            const wrapper = await mountLoadedPage();

            // Act
            await findPrimaryButton(wrapper, 'sets.loadParts')?.trigger('click');
            await vi.advanceTimersByTimeAsync(60_000);

            // Assert
            expect(mockGetRequest).toHaveBeenCalledTimes(15);
            expect(mockGetRequest).not.toHaveBeenCalledWith('/sets/75192-1/storage-map');
            expect(wrapper.findComponent(LoadingState).exists()).toBe(false);
            expect(wrapper.get('[data-testid="parts-error"]').text()).toBe('sets.syncTimeout');

            // Act & Assert — a retry starts as a plain load, without the old error
            mockGetRequest.mockReturnValue(new Promise(() => {}));
            await findPrimaryButton(wrapper, 'sets.loadParts')?.trigger('click');
            await vi.advanceTimersByTimeAsync(0);
            expect(wrapper.find('[data-testid="parts-error"]').exists()).toBe(false);
            expect(wrapper.findComponent(LoadingState).attributes('message')).toBe('sets.loadingParts');
        });
    });

    describe('missing parts', () => {
        const [regularPart, sparePart] = mockSetWithPartsResponse.parts;
        const plateWithoutImage = {
            id: 3,
            quantity: 4,
            isSpare: false,
            elementId: null,
            part: {id: 30, partNum: '30&22', name: 'Plate 2 x 2', category: null, imageUrl: null},
            color: {id: 5, name: 'Blue', rgb: '0000CC', isTransparent: false},
        };
        const completePart = {...plateWithoutImage, id: 4, part: {...plateWithoutImage.part, id: 40, name: 'Tile'}};
        const exactPart = {...completePart, id: 5, part: {...completePart.part, id: 50, name: 'Slope'}};
        const storageEntries = [
            {partId: 10, colorId: 1, storageOptionId: 5, storageOptionName: 'Drawer A', quantity: 3},
            {partId: 40, colorId: 5, storageOptionId: 5, storageOptionName: 'Drawer A', quantity: 9},
            {partId: 50, colorId: 5, storageOptionId: 5, storageOptionName: 'Drawer A', quantity: 4},
        ];

        const mountPageWithMissingParts = () =>
            mountPageWithParts([regularPart, sparePart, plateWithoutImage, completePart, exactPart], storageEntries);

        it('should count what is missing without the spares or a surplus', async () => {
            // Arrange & Act
            const wrapper = await mountPageWithMissingParts();

            // Assert — a surplus of 5 tiles doesn't make up for the missing bricks and plates
            expect(wrapper.text()).toContain('sets.uniqueParts: 2/4');
            expect(wrapper.text()).toContain('sets.totalPieces: 11/22');
            expect(missingToggle(wrapper)?.text()).toContain('(2)');
        });

        it('should list each missing part with a link to buy it once opened, and fold it away again', async () => {
            // Arrange
            const wrapper = await mountPageWithMissingParts();
            expect(wrapper.findAll('a')).toHaveLength(0);

            // Act
            await missingToggle(wrapper)?.trigger('click');

            // Assert
            const links = wrapper.findAll('a');
            expect(links.map((link) => link.attributes('href'))).toStrictEqual([
                'https://www.bricklink.com/v2/catalog/catalogitem.page?P=3001',
                'https://www.bricklink.com/v2/catalog/catalogitem.page?P=30%2622',
            ]);
            const rows = links.map((link) => link.element.parentElement?.textContent);
            expect(rows[0]).toContain('Brick 2 x 4');
            expect(rows[0]).toContain('3001 · Red');
            expect(rows[0]).toContain('3/10');
            expect(rows[1]).toContain('Plate 2 x 2');
            expect(rows[1]).toContain('30&22 · Blue');
            expect(rows[1]).toContain('0/4');
            expect(wrapper.findAll('img[w="10"]').map((img) => img.attributes('src'))).toStrictEqual([
                'https://example.com/3001.jpg',
            ]);

            // Act & Assert — fold away
            await missingToggle(wrapper)?.trigger('click');
            expect(wrapper.findAll('a')).toHaveLength(0);
        });

        it('should not offer a list of missing parts when the set can be built', async () => {
            // Arrange & Act
            const wrapper = await mountPageWithParts([completePart], storageEntries);

            // Assert
            expect(wrapper.text()).toContain('sets.readyToBuild');
            expect(missingToggle(wrapper)).toBeUndefined();
        });
    });

    describe('spare parts', () => {
        const spareEntry = {partId: 20, colorId: 5, storageOptionId: 8, storageOptionName: 'Spares box', quantity: 2};

        it('should show where a spare part is stored', async () => {
            // Arrange & Act
            const wrapper = await mountPageWithParts(mockSetWithPartsResponse.parts, [spareEntry]);

            // Assert
            const spare = wrapper.findAllComponents(PartListItem).find((part) => part.props('spare'));
            expect(spare?.text()).toBe('Spares box (2x)');
        });

        it('should open the place modal for a clicked spare part with its known locations', async () => {
            // Arrange
            const wrapper = await mountPageWithParts(mockSetWithPartsResponse.parts, [spareEntry]);

            // Act
            const spare = wrapper.findAllComponents(PartListItem).find((part) => part.props('spare'));
            await spare?.trigger('click');

            // Assert
            const modal = wrapper.findComponent({name: 'PlacePartModal'});
            expect(modal.props('partIdentity')).toMatchObject({partId: 20, partNum: '3002', colorId: 5});
            expect(modal.props('defaultQuantity')).toBe(2);
            expect(modal.props('existingLocations')).toStrictEqual([spareEntry]);
        });
    });
});
