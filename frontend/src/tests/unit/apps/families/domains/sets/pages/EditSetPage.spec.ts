import type {ComponentPublicInstance} from 'vue';

import EditSetPage from '@app/domains/sets/pages/EditSetPage.vue';
import {EntryNotFoundError} from '@script-development/fs-adapter-store';
import {flushPromises, shallowMount} from '@vue/test-utils';
import {AxiosError} from 'axios';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {ref} from 'vue';

const {
    createMockAxiosWithError,
    createMockFsHelpers,
    createMockStringTs,
    createMockFamilyServices,
    createMockFamilyStores,
    createMockUiInputs,
} = await vi.hoisted(() => import('../../../../../../helpers'));

vi.mock('axios', () => createMockAxiosWithError());
vi.mock('string-ts', () => createMockStringTs());
vi.mock('@script-development/fs-helpers', () => createMockFsHelpers());
vi.mock('@script-development/ui-inputs', () => createMockUiInputs());

vi.mock('@phosphor-icons/vue', () => ({PhX: {template: '<i />'}}));
vi.mock('@shared/components/ConfirmDialog.vue', () => ({
    default: {
        name: 'ConfirmDialog',
        props: ['open'],
        emits: ['confirm', 'cancel'],
        template: `
            <div>
                <slot />
                <button data-testid="confirm"><slot name="confirm" /></button>
                <button data-testid="cancel"><slot name="cancel" /></button>
            </div>
        `,
    },
}));
vi.mock('@shared/components/DangerButton.vue', () => ({
    default: {name: 'DangerButton', emits: ['click'], template: '<button><slot /></button>'},
}));
vi.mock('@shared/components/LoadingState.vue', () => ({default: {name: 'LoadingState', template: '<div />'}}));
vi.mock('@shared/components/PrimaryButton.vue', () => ({
    default: {name: 'PrimaryButton', template: '<button><slot /></button>'},
}));

const {mockGetOrFailById, mockGoToRoute, mockCurrentRouteId, mockPatch, mockDelete, mockRetrieveAll} = vi.hoisted(
    () => ({
        mockGetOrFailById: vi.fn<() => Promise<unknown>>(),
        mockGoToRoute: vi.fn<() => Promise<void>>(),
        mockCurrentRouteId: {value: 42},
        mockPatch: vi.fn<() => Promise<unknown>>(),
        mockDelete: vi.fn<() => Promise<void>>(),
        mockRetrieveAll: vi.fn<() => Promise<void>>(),
    }),
);

vi.mock('@app/services', () =>
    createMockFamilyServices({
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

const createMockAdapted = () => ({
    id: 42,
    setId: 10,
    setNum: '75192-1',
    quantity: 2,
    status: 'built' as const,
    purchaseDate: '2024-01-15',
    notes: 'Birthday gift',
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
        status: 'built' as const,
        purchaseDate: '2024-01-15',
        notes: 'Birthday gift',
    }),
    reset: vi.fn<() => void>(),
    update: vi.fn<() => Promise<void>>(),
    patch: mockPatch,
    delete: mockDelete,
});

// atom-at-call-site: the page composes FormField + SingleSelect (status) +
// NumberInput / DateInput / Textarea controls, and fills ConfirmDialog's button
// slots; unstub them so the slots render.
const renderPage = () =>
    shallowMount(EditSetPage, {
        global: {
            stubs: {
                FormField: false,
                SingleSelect: false,
                NumberInput: false,
                DateInput: false,
                Textarea: false,
                ConfirmDialog: false,
            },
        },
    });

describe('EditSetPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockCurrentRouteId.value = 42;
    });

    it('should fetch set on mount', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());

        // Act
        renderPage();
        await flushPromises();

        // Assert
        expect(mockGetOrFailById).toHaveBeenCalledWith(42);
    });

    it('should render page title with set name', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());

        // Act
        const wrapper = renderPage();
        await flushPromises();

        // Assert
        expect(wrapper.find('h1').text()).toBe('sets.editSet');
        expect(wrapper.text()).toContain('Millennium Falcon');
        expect(wrapper.text()).toContain('75192-1');
    });

    it('should populate form with existing data', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());

        // Act
        const wrapper = renderPage();
        await flushPromises();

        // Assert — quantity renders in the NumberInput; the status SingleSelect
        // renders its current value in the combobox trigger.
        expect((wrapper.get('input[type="number"]').element as HTMLInputElement).value).toBe('2');
        expect(wrapper.get('[role="combobox"]').text()).toBe('built');
        expect(wrapper.findComponent({name: 'SingleSelect'}).props('alphabeticalSort')).toBe(true);
    });

    it('should show loading state initially', () => {
        // Arrange
        mockGetOrFailById.mockReturnValue(new Promise(() => {}));

        // Act
        const wrapper = renderPage();

        // Assert
        expect(wrapper.findComponent({name: 'LoadingState'}).exists()).toBe(true);
    });

    it('should submit update with correct payload', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockPatch.mockResolvedValue({});
        const wrapper = renderPage();
        await flushPromises();

        // Act
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockPatch).toHaveBeenCalledWith({
            quantity: 2,
            status: 'built',
            purchaseDate: '2024-01-15',
            notes: 'Birthday gift',
        });
    });

    it('should update quantity on valid numeric input', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockPatch.mockResolvedValue({});
        const wrapper = renderPage();
        await flushPromises();

        // Act — a valid number flows through the NumberInput v-model into quantity
        await wrapper.get('input[type="number"]').setValue('5');
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockPatch).toHaveBeenCalledWith(expect.objectContaining({quantity: 5}));
    });

    it('should coerce a cleared quantity back to 1 on submit', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockPatch.mockResolvedValue({});
        const wrapper = renderPage();
        await flushPromises();

        // Act — clearing the NumberInput emits null; the submit path coerces (?? 1)
        await wrapper.get('input[type="number"]').setValue('');
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert — null quantity falls back to 1
        expect(mockPatch).toHaveBeenCalledWith(expect.objectContaining({quantity: 1}));
    });

    it('should patch the set with every value entered in the form', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockPatch.mockResolvedValue({});
        const wrapper = renderPage();
        await flushPromises();

        // Act
        await wrapper.get('input[type="number"]').setValue('3');
        const storedOption = wrapper.findAll('[role="option"]').find((option) => option.text() === 'sets.inStorage');
        await storedOption?.trigger('click');
        await wrapper.get('input[type="date"]').setValue('2025-02-20');
        await wrapper.get('textarea').setValue('Moved to the attic');
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockPatch).toHaveBeenCalledExactlyOnceWith({
            quantity: 3,
            status: 'in_storage',
            purchaseDate: '2025-02-20',
            notes: 'Moved to the attic',
        });
    });

    it('should offer each status under its own label', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());

        // Act
        const wrapper = renderPage();
        await flushPromises();

        // Assert
        expect(wrapper.findComponent({name: 'SingleSelect'}).props('options')).toStrictEqual([
            {id: 'sealed', label: 'sets.sealed'},
            {id: 'built', label: 'sets.built'},
            {id: 'in_progress', label: 'sets.inProgress'},
            {id: 'in_storage', label: 'sets.inStorage'},
            {id: 'incomplete', label: 'sets.incomplete'},
            {id: 'wishlist', label: 'sets.wishlist'},
        ]);
    });

    it('should name the set by its own number when it carries no nested set', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue({...createMockAdapted(), setNum: '10179-1', set: undefined});

        // Act
        const wrapper = renderPage();
        await flushPromises();

        // Assert
        expect(wrapper.text()).toContain('(10179-1)');
    });

    it('should label the confirm dialog buttons with what they do', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());

        // Act
        const wrapper = renderPage();
        await flushPromises();

        // Assert
        expect(wrapper.get('[data-testid="confirm"]').text()).toBe('sets.delete');
        expect(wrapper.get('[data-testid="cancel"]').text()).toBe('common.cancel');
    });

    it('should navigate to detail page on successful update', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockPatch.mockResolvedValue({});
        const wrapper = renderPage();
        await flushPromises();

        // Act
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockGoToRoute).toHaveBeenCalledWith('sets-detail', 42);
    });

    it('should not navigate on 422 validation error', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        const axiosError = new AxiosError('Validation failed');
        axiosError.response = {status: 422, data: {}, statusText: '', headers: {}, config: {} as never};
        mockPatch.mockRejectedValue(axiosError);
        const wrapper = renderPage();
        await flushPromises();

        // Act
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockGoToRoute).not.toHaveBeenCalled();
    });

    it('should rethrow non-422 errors', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        const axiosError = new AxiosError('Server error');
        axiosError.response = {status: 500, data: {}, statusText: '', headers: {}, config: {} as never};
        mockPatch.mockRejectedValue(axiosError);
        const wrapper = renderPage();
        await flushPromises();

        // Act
        const errorHandler = vi.fn<(err: unknown, instance: unknown, info: string) => void>();
        wrapper.vm.$.appContext.config.errorHandler = errorHandler;
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(errorHandler).toHaveBeenCalled();
        expect(errorHandler.mock.calls[0]?.[0]).toBe(axiosError);
        expect(mockGoToRoute).not.toHaveBeenCalled();
    });

    it('should open confirm dialog when delete button is clicked', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        const wrapper = renderPage();
        await flushPromises();

        // Act
        expect(wrapper.findComponent({name: 'ConfirmDialog'}).props('open')).toBe(false);
        (wrapper.findComponent({name: 'DangerButton'}).vm as ComponentPublicInstance).$emit('click');
        await wrapper.vm.$nextTick();

        // Assert
        expect(wrapper.findComponent({name: 'ConfirmDialog'}).props('open')).toBe(true);
    });

    it('should delete set and navigate to overview on confirm', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockDelete.mockResolvedValue(undefined);
        const wrapper = renderPage();
        await flushPromises();

        // Act
        (wrapper.findComponent({name: 'DangerButton'}).vm as ComponentPublicInstance).$emit('click');
        await wrapper.vm.$nextTick();
        (wrapper.findComponent({name: 'ConfirmDialog'}).vm as ComponentPublicInstance).$emit('confirm');
        await flushPromises();

        // Assert
        expect(mockDelete).toHaveBeenCalled();
        expect(mockGoToRoute).toHaveBeenCalledWith('sets');
    });

    it('should close dialog when user cancels confirmation', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        const wrapper = renderPage();
        await flushPromises();

        // Act
        (wrapper.findComponent({name: 'DangerButton'}).vm as ComponentPublicInstance).$emit('click');
        await wrapper.vm.$nextTick();
        (wrapper.findComponent({name: 'ConfirmDialog'}).vm as ComponentPublicInstance).$emit('cancel');
        await wrapper.vm.$nextTick();

        // Assert
        expect(mockDelete).not.toHaveBeenCalled();
        expect(wrapper.findComponent({name: 'ConfirmDialog'}).props('open')).toBe(false);
    });

    it('should render save and delete buttons', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());

        // Act
        const wrapper = renderPage();
        await flushPromises();

        // Assert
        const primaryButton = wrapper.findComponent({name: 'PrimaryButton'});
        expect(primaryButton.text()).toBe('sets.save');

        const dangerButton = wrapper.findComponent({name: 'DangerButton'});
        expect(dangerButton.exists()).toBe(true);
    });

    it('should call retrieveAll when store is empty on direct navigation (EntryNotFoundError path)', async () => {
        // Arrange
        mockGetOrFailById
            .mockRejectedValueOnce(new EntryNotFoundError('FamilySet', 42))
            .mockResolvedValueOnce(createMockAdapted());
        mockRetrieveAll.mockResolvedValue(undefined);

        // Act
        renderPage();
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
        const wrapper = renderPage();
        wrapper.vm.$.appContext.config.errorHandler = errorHandler;
        await flushPromises();

        // Assert
        expect(errorHandler).toHaveBeenCalled();
        expect(errorHandler.mock.calls[0]?.[0]).toBe(unexpectedError);
        expect(mockRetrieveAll).not.toHaveBeenCalled();
    });
});
