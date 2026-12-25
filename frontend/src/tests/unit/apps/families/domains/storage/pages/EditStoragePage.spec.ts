import type {ComponentPublicInstance} from 'vue';

import EditStoragePage from '@app/domains/storage/pages/EditStoragePage.vue';
import {EntryNotFoundError} from '@script-development/fs-adapter-store';
import {SingleSelect, TextInput} from '@script-development/ui-inputs';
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
const mockStorageOptions = vi.hoisted(() => ({
    value: [] as {
        id: number;
        name: string;
        parentId: number | null;
        gridRows?: number | null;
        gridColumns?: number | null;
    }[],
}));

vi.mock('@shared/components/ConfirmDialog.vue', () => ({
    default: {
        name: 'ConfirmDialog',
        props: ['open', 'title', 'message'],
        emits: ['confirm', 'cancel'],
        template: `
            <div>
                <button data-testid="confirm"><slot name="confirm" /></button>
                <button data-testid="cancel"><slot name="cancel" /></button>
            </div>
        `,
    },
}));

vi.mock('@shared/components/DangerButton.vue', () => ({
    default: {name: 'DangerButton', props: ['type', 'disabled'], template: '<button><slot /></button>'},
}));

vi.mock('@shared/components/LoadingState.vue', () => ({
    default: {name: 'LoadingState', props: ['message'], template: '<div />'},
}));

vi.mock('@shared/components/PrimaryButton.vue', () => ({
    default: {name: 'PrimaryButton', props: ['type', 'disabled'], template: '<button><slot /></button>'},
}));

vi.mock('axios', () => createMockAxiosWithError());
vi.mock('string-ts', () => createMockStringTs());
vi.mock('@script-development/fs-helpers', () => createMockFsHelpers());
vi.mock('@script-development/ui-inputs', () => createMockUiInputs());

vi.mock('@phosphor-icons/vue', () => ({PhX: {template: '<i />'}}));

// atom-at-call-site: the page composes FormField + the TextInput (name),
// Textarea (description) and NumberInput (row/column) atoms, and fills
// ConfirmDialog's button slots; unstub them so the slots render.
const renderPage = () =>
    shallowMount(EditStoragePage, {
        global: {
            stubs: {
                FormField: false,
                SingleSelect: false,
                TextInput: false,
                NumberInput: false,
                Textarea: false,
                ConfirmDialog: false,
            },
        },
    });

const {mockGetOrFailById, mockGoToRoute, mockCurrentRouteId, mockPatch, mockDelete, mockRetrieveAll} = vi.hoisted(
    () => ({
        mockGetOrFailById: vi.fn<() => Promise<unknown>>(),
        mockGoToRoute: vi.fn<() => Promise<void>>(),
        mockCurrentRouteId: {value: 5},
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
        storageOptionStoreModule: {
            getAll: mockStorageOptions,
            retrieveAll: mockRetrieveAll,
            getById: vi.fn<() => unknown>(),
            getOrFailById: mockGetOrFailById,
            generateNew: vi.fn<() => unknown>(),
        },
    }),
);

const createMockAdapted = () => ({
    id: 5,
    name: 'Lade A',
    description: 'Linkerla op plank 1',
    parentId: 2,
    row: 1,
    column: 2,
    gridRows: 4,
    gridColumns: 6,
    childIds: [6, 7],
    mutable: ref({
        name: 'Lade A',
        description: 'Linkerla op plank 1',
        parentId: 2,
        row: 1,
        column: 2,
        gridRows: 4,
        gridColumns: 6,
        childIds: [6, 7],
    }),
    reset: vi.fn<() => void>(),
    update: vi.fn<() => Promise<void>>(),
    patch: mockPatch,
    delete: mockDelete,
});

describe('EditStoragePage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockCurrentRouteId.value = 5;
        mockStorageOptions.value = [{id: 2, name: 'Cabinet', parentId: null, gridRows: 4, gridColumns: 6}];
    });

    it('should fetch storage option on mount', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());

        // Act
        renderPage();
        await flushPromises();

        // Assert
        expect(mockGetOrFailById).toHaveBeenCalledWith(5);
    });

    it('should render page title with storage name', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());

        // Act
        const wrapper = renderPage();
        await flushPromises();

        // Assert
        expect(wrapper.find('h1').text()).toBe('storage.editStorage');
        expect(wrapper.text()).toContain('Lade A');
    });

    it('should populate form with existing data', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());

        // Act
        const wrapper = renderPage();
        await flushPromises();

        // Assert — name via TextInput; row/column via NumberInput; description via Textarea
        expect(wrapper.findComponent(TextInput).props('modelValue')).toBe('Lade A');

        const numberValues = wrapper
            .findAll('input[type="number"]')
            .map((input) => (input.element as HTMLInputElement).value);
        expect(numberValues).toStrictEqual(['1', '2']);
        expect(wrapper.text()).toContain('storage.gridDimensions');
        expect(wrapper.findAll('input[type="number"]')[0]?.attributes('max')).toBe('4');
        expect(wrapper.findAll('input[type="number"]')[1]?.attributes('max')).toBe('6');

        expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('Linkerla op plank 1');
    });

    it('should exclude itself and all descendants from parent options', async () => {
        // Arrange
        mockStorageOptions.value = [
            {id: 2, name: 'Cabinet', parentId: null, gridRows: 4, gridColumns: 6},
            {id: 5, name: 'Lade A', parentId: 2},
            {id: 6, name: 'Bin A', parentId: 5},
            {id: 7, name: 'Drawer B', parentId: 6},
            {id: 8, name: 'Other drawer', parentId: 2},
        ];
        mockGetOrFailById.mockResolvedValue(createMockAdapted());

        // Act
        const wrapper = renderPage();
        await flushPromises();

        // Assert
        const options = (wrapper.findComponent(SingleSelect).props() as {options: {id: number; label: string}[]})
            .options;
        expect(options).toStrictEqual([
            {id: 2, label: 'Cabinet'},
            {id: 8, label: 'Other drawer'},
        ]);
        expect(wrapper.findComponent({name: 'SingleSelect'}).props('alphabeticalSort')).toBe(true);
        expect(options).not.toContainEqual({id: 5, label: 'Lade A'});
        expect(options).not.toContainEqual({id: 6, label: 'Bin A'});
        expect(options).not.toContainEqual({id: 7, label: 'Drawer B'});
    });

    it('should submit the selected parent id', async () => {
        // Arrange
        mockStorageOptions.value = [
            {id: 2, name: 'Cabinet', parentId: null, gridRows: 4, gridColumns: 6},
            {id: 5, name: 'Lade A', parentId: null, gridRows: null, gridColumns: null},
        ];
        const adapted = createMockAdapted();
        mockGetOrFailById.mockResolvedValue(adapted);
        mockPatch.mockResolvedValue({});
        const wrapper = renderPage();
        await flushPromises();

        // Act
        wrapper.findComponent(SingleSelect).vm.$emit('update:modelValue', 2);
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(adapted.mutable.value.parentId).toBe(2);
        expect(mockPatch).toHaveBeenCalledWith({
            name: 'Lade A',
            description: 'Linkerla op plank 1',
            parentId: 2,
            row: 1,
            column: 2,
        });
    });

    it('should patch the location with every value entered in the form', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockPatch.mockResolvedValue({});
        const wrapper = renderPage();
        await flushPromises();

        // Act
        await wrapper.get('input:not([type="number"])').setValue('Drawer B');
        await wrapper.get('textarea').setValue('Moved to plank 2');
        await wrapper.findAll('input[type="number"]')[0]?.setValue('3');
        await wrapper.findAll('input[type="number"]')[1]?.setValue('5');
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockPatch).toHaveBeenCalledExactlyOnceWith({
            name: 'Drawer B',
            description: 'Moved to plank 2',
            parentId: 2,
            row: 3,
            column: 5,
        });
    });

    it('should label the confirm dialog buttons with what they do', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());

        // Act
        const wrapper = renderPage();
        await flushPromises();

        // Assert
        expect(wrapper.get('[data-testid="confirm"]').text()).toBe('storage.delete');
        expect(wrapper.get('[data-testid="cancel"]').text()).toBe('common.cancel');
    });

    it('should update a number field on valid numeric input', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockPatch.mockResolvedValue({});
        const wrapper = renderPage();
        await flushPromises();

        // Act — a valid number flows through the NumberInput v-model into row
        await wrapper.findAll('input[type="number"]')[0]?.setValue('9');
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockPatch).toHaveBeenCalledWith(expect.objectContaining({row: 9}));
    });

    it('should clear a number field to null on empty input', async () => {
        // Arrange
        mockGetOrFailById.mockResolvedValue(createMockAdapted());
        mockPatch.mockResolvedValue({});
        const wrapper = renderPage();
        await flushPromises();

        // Act — clearing the NumberInput emits null into row
        await wrapper.findAll('input[type="number"]')[0]?.setValue('');
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockPatch).toHaveBeenCalledWith(expect.objectContaining({row: null}));
    });

    it('should hide and clear row and column when the selected parent has no grid', async () => {
        mockStorageOptions.value = [
            {id: 2, name: 'Cabinet', parentId: null, gridRows: 4, gridColumns: 6},
            {id: 3, name: 'Shelf', parentId: null, gridRows: null, gridColumns: null},
        ];
        const adapted = createMockAdapted();
        mockGetOrFailById.mockResolvedValue(adapted);
        const wrapper = renderPage();
        await flushPromises();

        wrapper.findComponent(SingleSelect).vm.$emit('update:modelValue', 3);
        await flushPromises();

        expect(wrapper.findAll('input[type="number"]')).toHaveLength(0);
        expect(adapted.mutable.value.row).toBeNull();
        expect(adapted.mutable.value.column).toBeNull();
    });

    it('should clear stored row and column when the initial parent has no grid', async () => {
        mockStorageOptions.value = [{id: 2, name: 'Shelf', parentId: null, gridRows: null, gridColumns: null}];
        const adapted = createMockAdapted();
        mockGetOrFailById.mockResolvedValue(adapted);
        mockPatch.mockResolvedValue({});
        const wrapper = renderPage();
        await flushPromises();

        expect(wrapper.findAll('input[type="number"]')).toHaveLength(0);
        expect(adapted.mutable.value.row).toBeNull();
        expect(adapted.mutable.value.column).toBeNull();

        await wrapper.find('form').trigger('submit');
        await flushPromises();

        expect(mockPatch).toHaveBeenCalledWith(expect.objectContaining({row: null, column: null}));
    });

    it.each([
        {
            parent: 'has rows but no columns',
            options: [{id: 2, name: 'Rack', parentId: null, gridRows: 4, gridColumns: null}],
        },
        {
            parent: 'has columns but no rows',
            options: [{id: 2, name: 'Rack', parentId: null, gridRows: null, gridColumns: 6}],
        },
        {parent: 'is not in the store', options: []},
    ])('should hide and clear row and column when the parent $parent', async ({options}) => {
        // Arrange
        mockStorageOptions.value = options;
        const adapted = createMockAdapted();
        mockGetOrFailById.mockResolvedValue(adapted);

        // Act
        const wrapper = renderPage();
        await flushPromises();

        // Assert
        expect(wrapper.findAll('input[type="number"]')).toHaveLength(0);
        expect(adapted.mutable.value).toMatchObject({row: null, column: null});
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
            name: 'Lade A',
            description: 'Linkerla op plank 1',
            parentId: 2,
            row: 1,
            column: 2,
        });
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
        expect(mockGoToRoute).toHaveBeenCalledWith('storage-detail', 5);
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

    it('should delete storage option and navigate to overview on confirm', async () => {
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
        expect(mockGoToRoute).toHaveBeenCalledWith('storage');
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
        expect(primaryButton.text()).toBe('storage.save');

        const dangerButton = wrapper.findComponent({name: 'DangerButton'});
        expect(dangerButton.exists()).toBe(true);
    });

    it('should call retrieveAll when store is empty on direct navigation (EntryNotFoundError path)', async () => {
        // Arrange
        mockGetOrFailById
            .mockRejectedValueOnce(new EntryNotFoundError('StorageOption', 5))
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
