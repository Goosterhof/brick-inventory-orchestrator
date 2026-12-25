import type {FamilySet, FamilySetDraft} from '@app/types/familySet';
import type {Ref} from 'vue';

import AddSetPage from '@app/domains/sets/pages/AddSetPage.vue';
import {FormField} from '@script-development/ui-inputs';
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
const mockStoreGetAll = vi.hoisted(() => ({value: [] as FamilySet[]}));
// The draft the page received from generateNew(); create() posts whatever this holds.
const issuedDraft = vi.hoisted(() => ({current: undefined as Ref<Omit<FamilySetDraft, 'setId'>> | undefined}));

// Mirrors the real GET /family-sets wire shape after camelization (ADR-0029):
// no top-level setNum — the set number lives nested at set.setNum.
const fetchedFamilySet = (setNum: string, overrides?: Partial<FamilySet>): FamilySet => ({
    id: 1,
    setId: 10,
    quantity: 2,
    status: 'built',
    purchaseDate: null,
    notes: null,
    set: {id: 10, setNum, name: 'Millennium Falcon', year: 2017, theme: null, numParts: 7541, imageUrl: null},
    ...overrides,
});

vi.mock('axios', () => createMockAxiosWithError());
vi.mock('string-ts', () => createMockStringTs());
vi.mock('@script-development/fs-helpers', () => createMockFsHelpers());
vi.mock('@script-development/ui-inputs', () => createMockUiInputs());
vi.mock('@shared/components/PrimaryButton.vue', () => ({
    default: {name: 'PrimaryButton', props: ['type', 'disabled'], template: '<button><slot /></button>'},
}));
vi.mock('@app/services', () =>
    createMockFamilyServices({
        familyAuthService: {isLoggedIn: {value: true}},
        familyRouterService: {goToRoute: mockGoToRoute},
        familyLoadingService: {isLoading: {value: false}},
    }),
);
vi.mock('@app/stores', () =>
    createMockFamilyStores({
        familySetStoreModule: {
            getAll: mockStoreGetAll,
            retrieveAll: vi.fn<() => Promise<void>>(),
            getById: vi.fn<() => unknown>(),
            getOrFailById: vi.fn<() => Promise<unknown>>(),
            generateNew: () => {
                const draft = {setNum: '', quantity: 1, status: 'sealed' as const, purchaseDate: null, notes: null};
                issuedDraft.current = ref({...draft});
                return {...draft, mutable: issuedDraft.current, reset: vi.fn<() => void>(), create: mockCreate};
            },
        },
    }),
);

// atom-at-call-site puts each control inside FormField's scoped slot, which a
// bare shallowMount won't render while FormField is stubbed. Unstub the package
// trio (kept light by the vi.mock above — no floating-ui) so the slot + controls
// render; everything else stays shallow (ADR-0012: unit tests use shallowMount).
const renderPage = () =>
    shallowMount(AddSetPage, {
        global: {
            stubs: {
                FormField: false,
                TextInput: false,
                NumberInput: false,
                DateInput: false,
                Textarea: false,
                SingleSelect: false,
            },
        },
    });

// The set-number field is the only text input on the page; v-model wires through
// the package TextInput, so we drive the DOM control rather than a molecule.
const setNumberInput = (wrapper: ReturnType<typeof renderPage>) => wrapper.get('input[type="text"]');

describe('AddSetPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockStoreGetAll.value = [];
    });

    it('should render page title', () => {
        // Arrange & Act
        const wrapper = renderPage();

        // Assert
        expect(wrapper.find('h1').text()).toBe('sets.addSet');
    });

    it('should render a labelled field per input', () => {
        // Arrange & Act
        const wrapper = renderPage();

        // Assert — five FormFields (setNum, quantity, status, purchaseDate, notes), each labelled
        expect(wrapper.findAllComponents(FormField)).toHaveLength(5);
        expect(wrapper.findAll('.ui-label')).toHaveLength(5);
        expect(wrapper.find('input[type="text"]').exists()).toBe(true);
        expect(wrapper.find('input[type="number"]').exists()).toBe(true);
        expect(wrapper.find('input[type="date"]').exists()).toBe(true);
        expect(wrapper.find('textarea').exists()).toBe(true);
        expect(wrapper.find('[role="combobox"]').exists()).toBe(true);
        expect(wrapper.findComponent({name: 'SingleSelect'}).props('alphabeticalSort')).toBe(true);
    });

    it('should render submit button', () => {
        // Arrange & Act
        const wrapper = renderPage();

        // Assert
        const button = wrapper.findComponent({name: 'PrimaryButton'});
        expect(button.exists()).toBe(true);
        expect(button.props('type')).toBe('submit');
        expect(button.text()).toBe('sets.add');
    });

    it('should call create on form submit', async () => {
        // Arrange
        mockCreate.mockResolvedValue({id: 1, setNum: '75192-1', quantity: 1, status: 'sealed'});
        const wrapper = renderPage();

        await setNumberInput(wrapper).setValue('75192-1');
        await flushPromises();

        // Act
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockCreate).toHaveBeenCalled();
    });

    it('should update quantity on valid numeric input and still submit', async () => {
        // Arrange
        mockCreate.mockResolvedValue({id: 1, setNum: '75192-1', quantity: 5, status: 'sealed'});
        const wrapper = renderPage();

        // Act — a valid number flows through the NumberInput v-model into quantity
        await wrapper.get('input[type="number"]').setValue('5');
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockCreate).toHaveBeenCalledOnce();
        expect(issuedDraft.current?.value.quantity).toBe(5);
    });

    it('should submit a cleared quantity as 1', async () => {
        // Arrange
        mockCreate.mockResolvedValue({id: 1, setNum: '75192-1', quantity: 1, status: 'sealed'});
        const wrapper = renderPage();

        // Act — clearing the number input emits null; the submit path coerces quantity back to 1
        await wrapper.get('input[type="number"]').setValue('');
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockCreate).toHaveBeenCalledOnce();
        expect(issuedDraft.current?.value.quantity).toBe(1);
    });

    it('should create the set with every value entered in the form', async () => {
        // Arrange
        mockCreate.mockResolvedValue({id: 1});
        const wrapper = renderPage();

        // Act
        await setNumberInput(wrapper).setValue('75192-1');
        await wrapper.get('input[type="number"]').setValue('3');
        const builtOption = wrapper.findAll('[role="option"]').find((option) => option.text() === 'sets.built');
        await builtOption?.trigger('click');
        await wrapper.get('input[type="date"]').setValue('2024-01-15');
        await wrapper.get('textarea').setValue('Birthday gift');
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockCreate).toHaveBeenCalledOnce();
        expect(issuedDraft.current?.value).toStrictEqual({
            setNum: '75192-1',
            quantity: 3,
            status: 'built',
            purchaseDate: '2024-01-15',
            notes: 'Birthday gift',
        });
    });

    it('should offer each status under its own label', () => {
        // Arrange & Act
        const wrapper = renderPage();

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

    it('should navigate to detail page on successful create', async () => {
        // Arrange
        mockCreate.mockResolvedValue({id: 42, setNum: '75192-1', quantity: 1, status: 'sealed'});
        const wrapper = renderPage();

        // Act
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockGoToRoute).toHaveBeenCalledWith('sets-detail', 42);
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

    it('should show not-found error on 404 and not navigate', async () => {
        // Arrange
        const axiosError = new AxiosError('Not found');
        axiosError.response = {status: 404, data: {}, statusText: '', headers: {}, config: {} as never};
        mockCreate.mockRejectedValue(axiosError);
        const wrapper = renderPage();

        // Act
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        const notFound = wrapper.find("[data-testid='not-found-error']");
        expect(notFound.exists()).toBe(true);
        expect(notFound.text()).toBe('sets.setNotFound');
        expect(mockGoToRoute).not.toHaveBeenCalled();
    });

    it('should clear not-found error when set number changes', async () => {
        // Arrange
        const axiosError = new AxiosError('Not found');
        axiosError.response = {status: 404, data: {}, statusText: '', headers: {}, config: {} as never};
        mockCreate.mockRejectedValue(axiosError);
        const wrapper = renderPage();
        await wrapper.find('form').trigger('submit');
        await flushPromises();
        expect(wrapper.find("[data-testid='not-found-error']").exists()).toBe(true);

        // Act
        await setNumberInput(wrapper).setValue('10179-1');
        await flushPromises();

        // Assert
        expect(wrapper.find("[data-testid='not-found-error']").exists()).toBe(false);
    });

    it('should clear the not-found error as soon as the form is submitted again', async () => {
        // Arrange
        const axiosError = new AxiosError('Not found');
        axiosError.response = {status: 404, data: {}, statusText: '', headers: {}, config: {} as never};
        mockCreate.mockRejectedValueOnce(axiosError).mockReturnValueOnce(new Promise(() => {}));
        const wrapper = renderPage();
        await wrapper.find('form').trigger('submit');
        await flushPromises();
        expect(wrapper.find("[data-testid='not-found-error']").exists()).toBe(true);

        // Act
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(mockCreate).toHaveBeenCalledTimes(2);
        expect(wrapper.find("[data-testid='not-found-error']").exists()).toBe(false);
    });

    it('should rethrow an error that got no response', async () => {
        // Arrange
        const networkError = new AxiosError('Network Error');
        mockCreate.mockRejectedValue(networkError);
        const wrapper = renderPage();
        const errorHandler = vi.fn<(err: unknown, instance: unknown, info: string) => void>();
        wrapper.vm.$.appContext.config.errorHandler = errorHandler;

        // Act
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        // Assert
        expect(errorHandler.mock.calls[0]?.[0]).toBe(networkError);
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

    it('should mark the set-number field required for assistive tech', () => {
        // Arrange & Act
        const wrapper = renderPage();

        // Assert — the atom conveys required state via aria-required (error-as-prop lib)
        expect(setNumberInput(wrapper).attributes('aria-required')).toBe('true');
    });

    describe('duplicate detection', () => {
        it('should show duplicate warning when entered set number matches a fetched set (nested set.setNum)', async () => {
            // Arrange — real resource shape: the set number lives at set.setNum, not top-level
            mockStoreGetAll.value = [fetchedFamilySet('75192-1')];
            const wrapper = renderPage();

            // Act
            await setNumberInput(wrapper).setValue('75192-1');
            await flushPromises();

            // Assert
            const warning = wrapper.find("[data-testid='duplicate-warning']");
            expect(warning.exists()).toBe(true);
            expect(warning.text()).toContain('sets.duplicateWarning');
        });

        it('should ignore spaces around the entered set number', async () => {
            // Arrange
            mockStoreGetAll.value = [fetchedFamilySet('75192-1')];
            const wrapper = renderPage();

            // Act
            await setNumberInput(wrapper).setValue(' 75192-1 ');
            await flushPromises();

            // Assert
            expect(wrapper.find("[data-testid='duplicate-warning']").exists()).toBe(true);
        });

        it('should fall back to top-level setNum when an entry has no nested set', async () => {
            // Arrange — draft-shaped entry without a nested set
            mockStoreGetAll.value = [fetchedFamilySet('75192-1', {setNum: '75192-1', set: undefined})];
            const wrapper = renderPage();

            // Act
            await setNumberInput(wrapper).setValue('75192-1');
            await flushPromises();

            // Assert
            expect(wrapper.find("[data-testid='duplicate-warning']").exists()).toBe(true);
        });

        it('should not show duplicate warning when set number does not match', async () => {
            // Arrange
            mockStoreGetAll.value = [fetchedFamilySet('10179-1', {quantity: 1, status: 'sealed'})];
            const wrapper = renderPage();

            // Act
            await setNumberInput(wrapper).setValue('75192-1');
            await flushPromises();

            // Assert
            expect(wrapper.find("[data-testid='duplicate-warning']").exists()).toBe(false);
        });

        it('should not show duplicate warning when set number is empty', () => {
            // Arrange
            mockStoreGetAll.value = [fetchedFamilySet('75192-1', {quantity: 1, status: 'sealed'})];

            // Act
            const wrapper = renderPage();

            // Assert
            expect(wrapper.find("[data-testid='duplicate-warning']").exists()).toBe(false);
        });

        it('should dismiss duplicate warning when dismiss button is clicked', async () => {
            // Arrange
            mockStoreGetAll.value = [fetchedFamilySet('75192-1')];
            const wrapper = renderPage();
            await setNumberInput(wrapper).setValue('75192-1');
            await flushPromises();

            // Act
            const dismissButton = wrapper.find("[data-testid='duplicate-warning'] button");
            await dismissButton.trigger('click');

            // Assert
            expect(wrapper.find("[data-testid='duplicate-warning']").exists()).toBe(false);
        });

        it('should reset dismissed state when set number changes', async () => {
            // Arrange
            mockStoreGetAll.value = [fetchedFamilySet('75192-1')];
            const wrapper = renderPage();
            await setNumberInput(wrapper).setValue('75192-1');
            await flushPromises();

            // Dismiss the warning
            const dismissButton = wrapper.find("[data-testid='duplicate-warning'] button");
            await dismissButton.trigger('click');
            expect(wrapper.find("[data-testid='duplicate-warning']").exists()).toBe(false);

            // Act — change set number to something else and back
            await setNumberInput(wrapper).setValue('10179-1');
            await flushPromises();
            await setNumberInput(wrapper).setValue('75192-1');
            await flushPromises();

            // Assert — warning reappears
            expect(wrapper.find("[data-testid='duplicate-warning']").exists()).toBe(true);
        });

        it('should not show duplicate warning when store is empty', async () => {
            // Arrange
            mockStoreGetAll.value = [];
            const wrapper = renderPage();

            // Act
            await setNumberInput(wrapper).setValue('75192-1');
            await flushPromises();

            // Assert
            expect(wrapper.find("[data-testid='duplicate-warning']").exists()).toBe(false);
        });
    });
});
