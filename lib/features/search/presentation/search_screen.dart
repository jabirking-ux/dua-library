import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/providers/app_providers.dart';
import '../../../app/theme/app_theme.dart';
import '../../../shared/widgets/dua_card.dart';
import '../../../shared/widgets/empty_state_view.dart';
import '../../duas/domain/entities/dua.dart';

final _searchQueryProvider = StateProvider<String>((ref) => '');

final _searchResultsProvider = FutureProvider<List<Dua>>((ref) async {
  final query = ref.watch(_searchQueryProvider).trim();
  if (query.isEmpty) return const <Dua>[];
  return ref.watch(duaRepositoryProvider).getDuas(
        DuaFilter(
          searchQuery: query,
          sortOrder: DuaSortOrder.recentlyUpdated,
          limit: 100,
        ),
      );
});

/// Real database-backed search across titles, meaning text, benefits text,
/// categories, and tags (never image contents).
class SearchScreen extends ConsumerStatefulWidget {
  const SearchScreen({super.key});

  @override
  ConsumerState<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends ConsumerState<SearchScreen> {
  late final TextEditingController _controller;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: ref.read(_searchQueryProvider));
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final query = ref.watch(_searchQueryProvider).trim();
    final resultsAsync = ref.watch(_searchResultsProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Search'),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.md,
              AppSpacing.xs,
              AppSpacing.md,
              AppSpacing.sm,
            ),
            child: TextField(
              controller: _controller,
              textInputAction: TextInputAction.search,
              onChanged: (value) {
                ref.read(_searchQueryProvider.notifier).state = value;
              },
              decoration: InputDecoration(
                hintText: 'Search titles, meanings, benefits, categories, tags…',
                prefixIcon: const Icon(Icons.search_rounded),
                suffixIcon: query.isEmpty
                    ? null
                    : IconButton(
                        tooltip: 'Clear search',
                        icon: const Icon(Icons.close_rounded),
                        onPressed: () {
                          _controller.clear();
                          ref.read(_searchQueryProvider.notifier).state = '';
                        },
                      ),
              ),
            ),
          ),
          Expanded(
            child: query.isEmpty
                ? const EmptyStateView(
                    icon: Icons.search_rounded,
                    title: 'Search your Dua Library',
                    subtitle:
                        'Find Duas by title, meaning text, benefits text, category, or tag.',
                  )
                : resultsAsync.when(
                    loading: () =>
                        const Center(child: CircularProgressIndicator()),
                    error: (error, _) => ErrorStateView(
                      message: error.toString(),
                      onRetry: () => ref.invalidate(_searchResultsProvider),
                    ),
                    data: (duas) {
                      if (duas.isEmpty) {
                        return EmptyStateView(
                          icon: Icons.search_off_rounded,
                          title: 'No matching Duas',
                          subtitle:
                              'No Duas matched "$query". Try another keyword.',
                        );
                      }
                      return ListView.separated(
                        padding: const EdgeInsets.all(AppSpacing.md),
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
                              ref.invalidate(_searchResultsProvider);
                              ref.invalidate(duaListProvider);
                              ref.invalidate(duaDetailProvider(dua.id));
                            },
                          );
                        },
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}
