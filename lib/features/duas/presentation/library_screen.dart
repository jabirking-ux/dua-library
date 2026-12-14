import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/providers/app_providers.dart';
import '../../../app/theme/app_theme.dart';
import '../../../shared/widgets/dua_card.dart';
import '../../../shared/widgets/empty_state_view.dart';
import '../domain/entities/dua.dart';

/// Main Library screen displaying saved Duas with category filtering & sorting.
class LibraryScreen extends ConsumerWidget {
  const LibraryScreen({super.key});

  String _sortLabel(DuaSortOrder order) {
    switch (order) {
      case DuaSortOrder.recentlyAdded:
        return 'Recently Added';
      case DuaSortOrder.recentlyUpdated:
        return 'Recently Updated';
      case DuaSortOrder.alphabetical:
        return 'Alphabetical';
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final filter = ref.watch(duaFilterProvider);
    final duasAsync = ref.watch(duaListProvider);
    final categoriesAsync = ref.watch(categoriesProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Dua Library'),
        actions: [
          PopupMenuButton<DuaSortOrder>(
            tooltip: 'Sort order',
            icon: const Icon(Icons.sort_rounded),
            initialValue: filter.sortOrder,
            onSelected: (order) {
              ref.read(duaFilterProvider.notifier).state = filter.copyWith(
                sortOrder: order,
              );
            },
            itemBuilder: (context) => DuaSortOrder.values
                .map(
                  (order) => PopupMenuItem<DuaSortOrder>(
                    value: order,
                    child: Row(
                      children: [
                        if (filter.sortOrder == order)
                          const Icon(Icons.check_rounded, size: 18)
                        else
                          const SizedBox(width: 18),
                        const SizedBox(width: AppSpacing.sm),
                        Text(_sortLabel(order)),
                      ],
                    ),
                  ),
                )
                .toList(),
          ),
          IconButton(
            tooltip: 'Categories & Tags',
            icon: const Icon(Icons.label_outline_rounded),
            onPressed: () => context.push('/categories'),
          ),
          IconButton(
            tooltip: 'Backup & Settings',
            icon: const Icon(Icons.settings_outlined),
            onPressed: () => context.push('/backup'),
          ),
        ],
      ),
      body: Column(
        children: [
          categoriesAsync.when(
            data: (categories) {
              if (categories.isEmpty) return const SizedBox.shrink();
              return SizedBox(
                height: 48,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(
                    horizontal: AppSpacing.md,
                    vertical: 6,
                  ),
                  itemCount: categories.length + 1,
                  separatorBuilder: (_, __) =>
                      const SizedBox(width: AppSpacing.xs),
                  itemBuilder: (context, index) {
                    if (index == 0) {
                      return FilterChip(
                        label: const Text('All'),
                        selected: filter.categoryId == null,
                        onSelected: (_) {
                          ref.read(duaFilterProvider.notifier).state = filter
                              .copyWith(clearCategory: true);
                        },
                      );
                    }
                    final category = categories[index - 1];
                    final selected = filter.categoryId == category.id;
                    return FilterChip(
                      label: Text(category.name),
                      selected: selected,
                      onSelected: (_) {
                        ref.read(duaFilterProvider.notifier).state = selected
                            ? filter.copyWith(clearCategory: true)
                            : filter.copyWith(categoryId: category.id);
                      },
                    );
                  },
                ),
              );
            },
            loading: () => const SizedBox.shrink(),
            error: (_, __) => const SizedBox.shrink(),
          ),
          Expanded(
            child: duasAsync.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (error, _) => ErrorStateView(
                message: error.toString(),
                onRetry: () => ref.invalidate(duaListProvider),
              ),
              data: (duas) {
                if (duas.isEmpty) {
                  final hasFilter = filter.categoryId != null;
                  return EmptyStateView(
                    icon: Icons.menu_book_rounded,
                    title: hasFilter
                        ? 'No Duas in this category'
                        : 'Your Dua Library is empty',
                    subtitle: hasFilter
                        ? 'Try selecting another category or add a new Dua.'
                        : 'Save your Dua images, meanings, and benefits in one calm place.',
                    actionLabel: hasFilter ? 'Show All' : 'Add First Dua',
                    onAction: () {
                      if (hasFilter) {
                        ref.read(duaFilterProvider.notifier).state = filter
                            .copyWith(clearCategory: true);
                      } else {
                        context.push('/duas/new');
                      }
                    },
                  );
                }
                return RefreshIndicator(
                  onRefresh: () async {
                    ref.invalidate(duaListProvider);
                    ref.invalidate(categoriesProvider);
                  },
                  child: ListView.separated(
                    padding: const EdgeInsets.fromLTRB(
                      AppSpacing.md,
                      AppSpacing.sm,
                      AppSpacing.md,
                      96,
                    ),
                    itemCount: duas.length,
                    separatorBuilder: (_, __) =>
                        const SizedBox(height: AppSpacing.sm),
                    itemBuilder: (context, index) {
                      final dua = duas[index];
                      return DuaCard(
                        dua: dua,
                        onTap: () => context.push('/duas/${dua.id}'),
                        onToggleFavorite: () async {
                          await ref
                              .read(duaRepositoryProvider)
                              .toggleFavorite(dua.id);
                          ref.invalidate(duaListProvider);
                          ref.invalidate(duaDetailProvider(dua.id));
                        },
                      );
                    },
                  ),
                );
              },
            ),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push('/duas/new'),
        icon: const Icon(Icons.add_rounded),
        label: const Text('New Dua'),
      ),
    );
  }
}
