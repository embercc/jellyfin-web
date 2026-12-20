import Close from '@mui/icons-material/Close';
import Autocomplete, { type AutocompleteRenderInputParams } from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import NativeSelect from '@mui/material/NativeSelect';
import TextField from '@mui/material/TextField';
import useMediaQuery from '@mui/material/useMediaQuery';
import React, { type FC, useCallback, useEffect, useMemo, useState } from 'react';

import { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';
import { ItemFields } from '@jellyfin/sdk/lib/generated-client/models/item-fields';

import { useGetItems } from 'hooks/useFetchItems';
import globalize from 'lib/globalize';
import type { LibraryViewSettings, ParentId } from 'types/library';
import { LibraryTab } from 'types/libraryTab';
import { getFiltersQuery } from 'utils/items';

import {
    SLOT_COUNT,
    allowedTagsForSlot,
    buildTagExpr,
    collectHashTagItems,
    filterTagsByQuery,
    parseTagExpr,
    sanitizeSlots,
    type TagExprOperator
} from '../utils/tagExpr';

interface TagExprBarProps {
    parentId: ParentId
    itemType: BaseItemKind[]
    viewType: LibraryTab
    libraryViewSettings: LibraryViewSettings
    setLibraryViewSettings: React.Dispatch<React.SetStateAction<LibraryViewSettings>>
}

interface TagExprSlotProps {
    index: number
    value: string
    options: string[]
    isPhone: boolean
    onChange: (index: number, value: string) => void
}

const operatorSelectSx = {
    width: '3.35em',
    minWidth: '3.35em',
    maxWidth: '3.5em',
    height: 44,
    minHeight: 44,
    '& .MuiNativeSelect-select': {
        boxSizing: 'border-box',
        height: 44,
        minHeight: 44,
        paddingTop: '10px',
        paddingBottom: '10px',
        paddingLeft: '4px',
        paddingRight: '18px'
    },
    '& .MuiNativeSelect-icon': {
        right: 0
    }
};

const TagExprSlot: FC<TagExprSlotProps> = ({
    index,
    value,
    options,
    isPhone,
    onChange
}) => {
    const [ inputValue, setInputValue ] = useState(value || '');
    const filteredOptions = useMemo(
        () => filterTagsByQuery(options, inputValue, value),
        [ inputValue, options, value ]
    );
    const showList = filteredOptions.length > 0;

    useEffect(() => {
        setInputValue(value || '');
    }, [ value ]);

    const filterOptions = useCallback((available: string[]) => (
        filterTagsByQuery(available, inputValue, value)
    ), [ inputValue, value ]);

    const handleInputChange = useCallback((_event: React.SyntheticEvent, nextInput: string, reason: string) => {
        if (reason === 'reset') {
            return;
        }

        setInputValue(nextInput);
    }, []);

    const handleChange = useCallback((_event: React.SyntheticEvent, nextValue: string | null) => {
        onChange(index, nextValue || '');
        setInputValue(nextValue || '');
    }, [ index, onChange ]);

    const handleBlur = useCallback(() => {
        setInputValue(value || '');
    }, [ value ]);

    const handleClear = useCallback(() => {
        onChange(index, '');
    }, [ index, onChange ]);

    const renderInput = useCallback((params: AutocompleteRenderInputParams) => (
        <TextField
            {...params}
            variant='standard'
            slotProps={{
                htmlInput: {
                    ...params.inputProps,
                    'aria-label': globalize.translate('LabelTagExprSlot')
                }
            }}
        />
    ), []);

    return (
        <Box
            className='tagExprSlotWrap'
            sx={{
                display: 'flex',
                alignItems: 'center',
                minWidth: 0,
                flex: isPhone ? 1 : '0 1 auto',
                maxWidth: {
                    xs: 'none',
                    md: '16em'
                }
            }}
        >
            <Autocomplete
                className='tagExprSlot'
                options={options}
                value={value || null}
                inputValue={inputValue}
                openOnFocus
                autoHighlight
                forcePopupIcon
                selectOnFocus
                handleHomeEndKeys
                filterOptions={filterOptions}
                noOptionsText=''
                onInputChange={handleInputChange}
                onChange={handleChange}
                onBlur={handleBlur}
                renderInput={renderInput}
                slotProps={{
                    popper: {
                        placement: 'bottom-start',
                        sx: {
                            display: showList ? undefined : 'none',
                            width: '16em !important'
                        }
                    },
                    paper: {
                        sx: {
                            display: showList ? undefined : 'none'
                        }
                    },
                    listbox: {
                        sx: {
                            '& .MuiAutocomplete-option': {
                                whiteSpace: 'nowrap'
                            }
                        }
                    }
                }}
                sx={{
                    minWidth: isPhone ? 0 : '8.5em',
                    width: isPhone ? '100%' : undefined,
                    maxWidth: {
                        xs: 'none',
                        md: '14em'
                    },
                    flex: 1,
                    '& .MuiInput-root': {
                        minHeight: 44,
                        paddingTop: '6px',
                        paddingBottom: '6px'
                    },
                    '& .MuiInput-input': {
                        paddingTop: '8px',
                        paddingBottom: '8px'
                    },
                    '& .MuiAutocomplete-clearIndicator': {
                        display: 'none'
                    }
                }}
            />
            {!!value && (
                <IconButton
                    className='tagExprClear'
                    size='small'
                    aria-label={globalize.translate('LabelTagExprClear')}
                    onClick={handleClear}
                    sx={{
                        width: 44,
                        height: 44,
                        marginLeft: 0.25
                    }}
                >
                    <Close fontSize='small' />
                </IconButton>
            )}
        </Box>
    );
};

const TagExprBar: FC<TagExprBarProps> = ({
    parentId,
    itemType,
    viewType,
    libraryViewSettings,
    setLibraryViewSettings
}) => {
    const isPhone = useMediaQuery(t => t.breakpoints.down('sm'));
    const parsed = useMemo(
        () => parseTagExpr(libraryViewSettings.TagExpr),
        [ libraryViewSettings.TagExpr ]
    );
    const [ slots, setSlots ] = useState<string[]>(parsed.slots);
    const [ ops, setOps ] = useState<TagExprOperator[]>(parsed.ops);

    const tagItemsResult = useGetItems({
        parentId: parentId ?? undefined,
        recursive: true,
        includeItemTypes: itemType,
        fields: [ ItemFields.Tags ],
        enableImages: false,
        enableTotalRecordCount: false,
        ...getFiltersQuery(viewType, libraryViewSettings)
    });

    const hashTagItems = useMemo(
        () => collectHashTagItems(tagItemsResult.data?.Items),
        [ tagItemsResult.data?.Items ]
    );
    const tagItemsReady = tagItemsResult.isSuccess;

    useEffect(() => {
        setSlots(parsed.slots);
        setOps(parsed.ops);
    }, [ parsed.ops, parsed.slots ]);

    const persistExpression = useCallback((nextSlots: string[], nextOps: TagExprOperator[]) => {
        const nextExpr = buildTagExpr(nextSlots, nextOps);
        setLibraryViewSettings((prevState) => {
            const previousExpr = prevState.TagExpr || '';
            if (previousExpr === nextExpr) {
                return prevState;
            }

            return {
                ...prevState,
                StartIndex: 0,
                TagExpr: nextExpr || undefined
            };
        });
    }, [ setLibraryViewSettings ]);

    useEffect(() => {
        if (!tagItemsReady) {
            return;
        }

        const nextSlots = sanitizeSlots(hashTagItems, parsed.slots, parsed.ops);
        const nextExpr = buildTagExpr(nextSlots, parsed.ops);
        if (nextExpr !== (libraryViewSettings.TagExpr || '')) {
            persistExpression(nextSlots, parsed.ops);
        } else {
            setSlots(nextSlots);
        }
    }, [ hashTagItems, libraryViewSettings.TagExpr, parsed.ops, parsed.slots, persistExpression, tagItemsReady ]);

    const allowedBySlot = useMemo(() => {
        return Array.from({ length: SLOT_COUNT }, (_, index) => (
            allowedTagsForSlot(hashTagItems, slots, ops, index)
        ));
    }, [ hashTagItems, ops, slots ]);
    const optionsBySlot = useMemo(() => (
        allowedBySlot.map((allowed, index) => (
            slots[index] && !allowed.includes(slots[index]) ?
                [ slots[index], ...allowed ] :
                allowed
        ))
    ), [ allowedBySlot, slots ]);

    const onSlotChange = useCallback((index: number, value: string) => {
        const nextSlots = slots.slice();
        nextSlots[index] = value;
        const sanitized = tagItemsReady ? sanitizeSlots(hashTagItems, nextSlots, ops) : nextSlots;
        setSlots(sanitized);
        persistExpression(sanitized, ops);
    }, [ hashTagItems, ops, persistExpression, slots, tagItemsReady ]);

    const onOpChange = useCallback((index: number, value: TagExprOperator) => {
        const nextOps = ops.slice() as TagExprOperator[];
        nextOps[index] = value;
        const sanitized = tagItemsReady ? sanitizeSlots(hashTagItems, slots, nextOps) : slots;
        setOps(nextOps);
        setSlots(sanitized);
        persistExpression(sanitized, nextOps);
    }, [ hashTagItems, ops, persistExpression, slots, tagItemsReady ]);

    const renderOperator = (index: number) => (
        <NativeSelect
            className='tagExprOp'
            value={ops[index] || '&&'}
            inputProps={{
                'aria-label': globalize.translate('LabelTagExprOperator')
            }}
            // eslint-disable-next-line react/jsx-no-bind
            onChange={(event) => onOpChange(index, event.target.value as TagExprOperator)}
            sx={operatorSelectSx}
        >
            <option value='&&'>&&</option>
            <option value='||'>||</option>
        </NativeSelect>
    );

    const renderSlot = (index: number) => (
        <TagExprSlot
            index={index}
            value={slots[index] || ''}
            options={optionsBySlot[index]}
            isPhone={isPhone}
            onChange={onSlotChange}
        />
    );

    return (
        <Box
            className='tagExprBar'
            sx={{
                display: 'flex',
                flexDirection: isPhone ? 'column' : 'row',
                flexWrap: isPhone ? 'nowrap' : 'wrap',
                alignItems: isPhone ? 'stretch' : 'flex-end',
                justifyContent: 'center',
                gap: 0.75,
                flexGrow: 1,
                width: isPhone ? '100%' : undefined,
                minWidth: {
                    xs: '100%',
                    md: 0
                },
                marginTop: {
                    xs: 1,
                    sm: 0.5
                },
                marginBottom: 0.5
            }}
        >
            {Array.from({ length: SLOT_COUNT }, (_, index) => (
                isPhone ? (
                    <Box
                        key={`tag-expr-${index}`}
                        className='tagExprRow'
                        sx={{
                            display: 'flex',
                            alignItems: 'flex-end',
                            gap: 0.75,
                            width: '100%'
                        }}
                    >
                        {index > 0 && renderOperator(index - 1)}
                        {renderSlot(index)}
                    </Box>
                ) : (
                    <React.Fragment key={`tag-expr-${index}`}>
                        {index > 0 && renderOperator(index - 1)}
                        {renderSlot(index)}
                    </React.Fragment>
                )
            ))}
        </Box>
    );
};

export default TagExprBar;
