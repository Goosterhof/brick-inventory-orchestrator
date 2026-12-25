import type {StorageOption} from '@app/types/storageOption';
import type {Adapted} from '@script-development/fs-adapter-store';
import type {ComponentPublicInstance} from 'vue';

import StorageTreeNode from '@app/domains/storage/components/StorageTreeNode.vue';
import {shallowMount} from '@vue/test-utils';
import {describe, expect, it, vi} from 'vitest';

const {createMockFamilyServices} = await vi.hoisted(() => import('../../../../../../helpers'));

vi.mock('@shared/components/ListItemButton.vue', () => ({
    default: {
        name: 'ListItemButton',
        emits: ['click'],
        template: '<button @click="$emit(\'click\')"><slot /></button>',
    },
}));

// Prints the replacements beside the key, so a swapped or missing one shows.
vi.mock('@app/services', () =>
    createMockFamilyServices({
        familyTranslationService: {
            t: (key: string, params?: Record<string, string>) => ({
                value: params ? `${key} ${JSON.stringify(params)}` : key,
            }),
        },
    }),
);

const createOption = (overrides: Partial<StorageOption>): Adapted<StorageOption> =>
    ({
        id: 1,
        name: 'Cabinet',
        description: null,
        parentId: null,
        row: null,
        column: null,
        gridRows: null,
        gridColumns: null,
        childIds: [],
        ...overrides,
    }) as Adapted<StorageOption>;

const cabinet = createOption({id: 1, name: 'Cabinet', childIds: [2, 3]});
const drawer = createOption({id: 2, name: 'Drawer', parentId: 1, childIds: [4]});
const shelf = createOption({id: 3, name: 'Shelf', parentId: 1});
const bin = createOption({id: 4, name: 'Bin', parentId: 2});
const otherCabinet = createOption({id: 5, name: 'Other cabinet'});

const renderNode = (option: Adapted<StorageOption>, options: Adapted<StorageOption>[] = [option]) =>
    shallowMount(StorageTreeNode, {props: {option, options}, global: {stubs: {ListItemButton: false}}});

interface NodeProps {
    option: Adapted<StorageOption>;
    options: Adapted<StorageOption>[];
}

/** The nodes this one renders for its children, itself left out. They stay stubs. */
const childNodes = (wrapper: ReturnType<typeof renderNode>) =>
    wrapper.findAllComponents({name: 'StorageTreeNode'}).filter((node) => node.element !== wrapper.element);

describe('StorageTreeNode', () => {
    it('should show only the name of a location without details', () => {
        // Arrange & Act
        const wrapper = renderNode(createOption({}));

        // Assert
        expect(wrapper.text()).toBe('Cabinet');
        expect(wrapper.findAll('p')).toHaveLength(1);
        expect(wrapper.findAll('span')).toHaveLength(0);
    });

    it('should show the description, grid size, sub-location count and position', () => {
        // Arrange & Act
        const wrapper = renderNode(
            createOption({
                description: 'Left of the door',
                gridRows: 4,
                gridColumns: 6,
                childIds: [2, 3, 4],
                row: 1,
                column: 2,
            }),
        );

        // Assert
        expect(wrapper.findAll('p').map((p) => p.text())).toStrictEqual([
            'Cabinet',
            'Left of the door',
            'storage.gridDimensions {"rows":"4","columns":"6"}',
        ]);
        expect(wrapper.findAll('span').map((span) => span.text())).toStrictEqual([
            'storage.subLocationsCount {"count":"3"}',
            'storage.rowColumnLabel {"row":"1","column":"2"}',
        ]);
    });

    it.each([
        {missing: 'grid rows', values: {gridColumns: 6}},
        {missing: 'grid columns', values: {gridRows: 4}},
        {missing: 'row', values: {column: 2}},
        {missing: 'column', values: {row: 1}},
    ])('should leave out a grid size or position without its $missing', ({values}) => {
        // Arrange & Act
        const wrapper = renderNode(createOption(values));

        // Assert
        expect(wrapper.text()).toBe('Cabinet');
    });

    it('should render a node for each direct child, and hand it the whole list to find its own children in', () => {
        // Arrange
        const options = [otherCabinet, bin, cabinet, drawer, shelf];

        // Act
        const wrapper = renderNode(cabinet, options);

        // Assert — the bin belongs to the drawer, so the drawer's own node renders it
        const children = childNodes(wrapper).map((node) => node.props() as NodeProps);
        expect(children).toStrictEqual([
            {option: drawer, options},
            {option: shelf, options},
        ]);
    });

    it('should render no child nodes for a location without children in the list', () => {
        // Arrange & Act
        const wrapper = renderNode(shelf, [cabinet, drawer, shelf, bin]);

        // Assert
        expect(childNodes(wrapper)).toHaveLength(0);
        expect(wrapper.find("[m='l-8']").exists()).toBe(false);
    });

    it('should select its own id when clicked', async () => {
        // Arrange
        const wrapper = renderNode(cabinet, [cabinet, drawer]);

        // Act
        await wrapper.findComponent({name: 'ListItemButton'}).trigger('click');

        // Assert
        expect(wrapper.emitted('select')).toStrictEqual([[1]]);
    });

    it('should pass on the id a child node selects, which may be from deeper down', async () => {
        // Arrange
        const wrapper = renderNode(cabinet, [cabinet, drawer, bin]);

        // Act
        for (const node of childNodes(wrapper)) (node.vm as ComponentPublicInstance).$emit('select', bin.id);
        await wrapper.vm.$nextTick();

        // Assert
        expect(wrapper.emitted('select')).toStrictEqual([[4]]);
    });
});
