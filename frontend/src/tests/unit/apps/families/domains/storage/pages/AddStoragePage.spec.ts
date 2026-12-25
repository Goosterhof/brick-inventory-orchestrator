import type {StorageOption} from '@app/types/storageOption';
import type {Ref} from 'vue';

import AddStoragePage from '@app/domains/storage/pages/AddStoragePage.vue';
import {FormField, SingleSelect, TextInput} from '@script-development/ui-inputs';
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

const {mockCreate, mockGoToRoute} = vi.hoisted(() => ({
    mockCreate: vi.fn<() => Promise<unknown>>(),
    mockGoToRoute: vi.fn<() => Promise<void>>(),
}));

const mockStorageOptions = vi.hoisted(() => ({
    value: [] as {id: number; name: string; gridRows: number | null; gridColumns: number | null}[],
}));
const mockRetrieveAll = vi.hoisted(() => vi.fn<() => Promise<void>>());
// The draft the page received from generateNew(); create() posts whatever this holds.
const issuedDraft = vi.hoisted(() => ({current: undefined as Ref<Omit<StorageOption, 'id'>> | undefined}));

vi.mock('@shared/components/PrimaryButton.vue', () => ({
    default: {name: 'PrimaryButton', props: ['type', 'disabled'], template: '<button><slot /></button>'},
}));

vi.mock('axios', () => createMockAxiosWithError());
vi.mock('string-ts', () => createMockStringTs());
vi.mock('@script-development/fs-helpers', () => createMockFsHelpers());
vi.mock('@script-development/ui-inputs', () => createMockUiInputs());
vi.mock('@app/services', () =>
    createMockFamilyServices({
        familyAuthService: {isLoggedIn: {value: true}},
        familyRouterService: {goToRoute: mockGoToRoute},
        familyLoadingService: {isLoading: {value: false}},
    }),
);
vi.mock('@app/stores', () =>
    createMockFamilyStores({
        storageOptionStoreModule: {
            getAll: mockStorageOptions,
            retrieveAll: mockRetrieveAll,
            getById: vi.fn<() => unknown>(),
            getOrFailById: vi.fn<() => Promise<unknown>>(),
            generateNew: () => {
                const draft = {
                    name: '',
                    description: null,
                    parentId: null,
                    row: null,
                    column: null,
                    gridRows: null,
                    gridColumns: null,
                    childIds: [],
                };
                issuedDraft.current = ref({...draft});
                return {...draft, mutable: issuedDraft.current, reset: vi.fn<() => void>(), create: mockCreate};
            },
        },
    }),
);

// atom-at-call-site: unstub the package controls so the FormField slots + the
// TextInput / NumberInput / Textarea atoms render.
const renderPage = () =>
    shallowMount(AddStoragePage, {
        global: {stubs: {FormField: false, SingleSelect: false, TextInput: false, NumberInput: false, Textarea: false}},
    });

describe('AddStoragePage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockStorageOptions.value = [];
    });

    it('should render page title', () => {
        // Arrange & Act
        const wrapper = renderPage();

        // Assert
        expect(wrapper.find('h1').text()).toBe('storage.addStorage');
    });

    it('should render form fields', () => {
        // Arrange & Act
        const wrapper = renderPage();

        // Assert — grid dimensions plus name, parent and description; coordinates need a gridded parent.
        expect(wrapper.findAllComponents(FormField)).toHaveLength(5);
        const labels = wrapper.findAll('.ui-label').map((label) => label.text().replace(/\*$/, ''));
        expect(labels).toStrictEqual([
            'storage.name',
            'storage.gridRows',
            'storage.gridColumns',
            'storage.parentLocation',
            'storage.description',
        ]);

        // name is a TextInput; description a Textarea; row/column are NumberInputs
        expect(wrapper.findAllComponents(TextInput)).toHaveLength(1);
        expect(wrapper.find('textarea').exists()).toBe(true);
        expect(wrapper.findAll('input[type="number"]')).toHaveLength(2);
        expect(wrapper.findComponent(SingleSelect).exists()).toBe(true);
        expect(wrapper.findComponent({name: 'SingleSelect'}).props('alphabeticalSort')).toBe(true);
    });

    it('should render submit button', () => {
        // Arrange & Act
        const wrapper = renderPage();

        // Assert
        const button = wrapper.findComponent({name: 'PrimaryButton'});
        expect(button.exists()).toBe(true);
        expect(button.props('type')).toBe('submit');
        expect(button.text()).toBe('storage.add');
    });

    it('should call create on form submit', async () => {
        // Arrange
        mockCreate.mockResolvedValue({
            id: 1,
            name: 'Lade A',
            description: null,
            parentId: null,
            row: null,
            column: null,
            childIds: [],
        });
        const wrapper = renderPage();

        const textInput = wrapper.findComponent(TextInput);
        textInput.vm.$emit('update:modelValue', 'Lade A');
        await flushPromises();

        // Act
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockCreate).toHaveBeenCalled();
    });

    it('should accept a numeric row value', async () => {
        // Arrange
        mockCreate.mockResolvedValue({id: 1, name: 'Lade A', childIds: []});
        const wrapper = renderPage();

        // Act — a valid number flows through the first grid dimension.
        await wrapper.findAll('input[type="number"]')[0]?.setValue('3');
        await wrapper.findAll('input[type="number"]')[1]?.setValue('4');
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockCreate).toHaveBeenCalledOnce();
        expect(issuedDraft.current?.value).toMatchObject({gridRows: 3, gridColumns: 4});
    });

    it('should clear a number field to null on empty input', async () => {
        // Arrange
        mockCreate.mockResolvedValue({id: 1, name: 'Lade A', childIds: []});
        const wrapper = renderPage();

        // Act — clearing the first grid dimension emits null.
        await wrapper.findAll('input[type="number"]')[0]?.setValue('3');
        await wrapper.findAll('input[type="number"]')[0]?.setValue('');
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockCreate).toHaveBeenCalledOnce();
        expect(issuedDraft.current?.value.gridRows).toBeNull();
    });

    it('should require each grid dimension only once the other is filled', async () => {
        // Arrange
        const wrapper = renderPage();
        const gridInputs = () => wrapper.findAll('input[type="number"]');
        const required = () => gridInputs().map((input) => input.attributes('aria-required') === 'true');
        expect(required()).toStrictEqual([false, false]);

        // Act & Assert
        await gridInputs()[0]?.setValue('3');
        expect(required()).toStrictEqual([false, true]);
        await gridInputs()[0]?.setValue('');
        await gridInputs()[1]?.setValue('4');
        expect(required()).toStrictEqual([true, false]);
    });

    describe('parent location', () => {
        beforeEach(() => {
            mockStorageOptions.value = [
                {id: 2, name: 'Cabinet', gridRows: 4, gridColumns: 6},
                {id: 3, name: 'Shelf', gridRows: null, gridColumns: null},
                {id: 4, name: 'Half a grid', gridRows: 4, gridColumns: null},
                {id: 5, name: 'Other cabinet', gridRows: 2, gridColumns: 3},
                {id: 6, name: 'Other half', gridRows: null, gridColumns: 6},
            ];
        });

        const chooseParent = async (wrapper: ReturnType<typeof renderPage>, name: string) => {
            const option = wrapper.findAll('[role="option"]').find((candidate) => candidate.text() === name);
            await option?.trigger('click');
        };
        const labels = (wrapper: ReturnType<typeof renderPage>) => wrapper.findAll('.ui-label').map((l) => l.text());

        it('should load the locations and offer each as a parent', () => {
            // Arrange & Act
            const wrapper = renderPage();

            // Assert
            expect(mockRetrieveAll).toHaveBeenCalledOnce();
            expect(wrapper.findComponent({name: 'SingleSelect'}).props('options')).toStrictEqual([
                {id: 2, label: 'Cabinet'},
                {id: 3, label: 'Shelf'},
                {id: 4, label: 'Half a grid'},
                {id: 5, label: 'Other cabinet'},
                {id: 6, label: 'Other half'},
            ]);
        });

        it('should ask for a row and column within the grid of the chosen parent', async () => {
            // Arrange
            const wrapper = renderPage();

            // Act
            await chooseParent(wrapper, 'Cabinet');

            // Assert
            expect(labels(wrapper).slice(-2)).toStrictEqual(['storage.row', 'storage.column']);
            const [rowInput, columnInput] = wrapper.findAll('input[type="number"]').slice(-2);
            expect(rowInput?.attributes('max')).toBe('4');
            expect(columnInput?.attributes('max')).toBe('6');
        });

        it.each(['Shelf', 'Half a grid', 'Other half'])('should not ask for a row and column in %s', async (name) => {
            // Arrange
            const wrapper = renderPage();

            // Act
            await chooseParent(wrapper, name);

            // Assert
            expect(labels(wrapper)).not.toContain('storage.row');
            expect(labels(wrapper)).not.toContain('storage.column');
        });

        it('should create the location with every value entered in the form', async () => {
            // Arrange
            mockCreate.mockResolvedValue({id: 9});
            const wrapper = renderPage();

            // Act
            await wrapper.get('input:not([type="number"])').setValue('Drawer A');
            await wrapper.get('textarea').setValue('Left of the door');
            await chooseParent(wrapper, 'Cabinet');
            const [rowInput, columnInput] = wrapper.findAll('input[type="number"]').slice(-2);
            await rowInput?.setValue('1');
            await columnInput?.setValue('2');
            await wrapper.find('form').trigger('submit');
            await flushPromises();

            // Assert
            expect(mockCreate).toHaveBeenCalledOnce();
            expect(issuedDraft.current?.value).toStrictEqual({
                name: 'Drawer A',
                description: 'Left of the door',
                parentId: 2,
                row: 1,
                column: 2,
                gridRows: null,
                gridColumns: null,
                childIds: [],
            });
        });

        it('should forget the row and column when another parent is chosen', async () => {
            // Arrange
            const wrapper = renderPage();
            await chooseParent(wrapper, 'Cabinet');
            const [rowInput, columnInput] = wrapper.findAll('input[type="number"]').slice(-2);
            await rowInput?.setValue('4');
            await columnInput?.setValue('6');
            expect(issuedDraft.current?.value).toMatchObject({row: 4, column: 6});

            // Act
            await chooseParent(wrapper, 'Other cabinet');

            // Assert
            expect(issuedDraft.current?.value).toMatchObject({parentId: 5, row: null, column: null});
        });
    });

    it('should navigate to detail page on successful create', async () => {
        // Arrange
        mockCreate.mockResolvedValue({
            id: 7,
            name: 'Lade A',
            description: null,
            parentId: null,
            row: null,
            column: null,
            childIds: [],
        });
        const wrapper = renderPage();

        // Act
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockGoToRoute).toHaveBeenCalledWith('storage-detail', 7);
    });

    it('should not navigate on 422 validation error', async () => {
        // Arrange
        const axiosError = new AxiosError('Validation failed');
        axiosError.response = {status: 422, data: {}, statusText: '', headers: {}, config: {} as never};
        mockCreate.mockRejectedValue(axiosError);
        const wrapper = renderPage();

        // Act
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockGoToRoute).not.toHaveBeenCalled();
    });

    it('should rethrow non-422 errors', async () => {
        // Arrange
        const axiosError = new AxiosError('Server error');
        axiosError.response = {status: 500, data: {}, statusText: '', headers: {}, config: {} as never};
        mockCreate.mockRejectedValue(axiosError);
        const wrapper = renderPage();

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

    it('should mark the name field required', () => {
        // Arrange & Act
        const wrapper = renderPage();

        // Assert — name is the first field
        const fields = wrapper.findAllComponents(FormField);
        expect(fields[0]?.props('required')).toBe(true);
    });
});
