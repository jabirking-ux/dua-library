import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/providers/app_providers.dart';
import '../../../app/theme/app_theme.dart';
import '../../../shared/widgets/dua_card.dart';
import '../../../shared/widgets/empty_state_view.dart';
import '../../duas/domain/entities/dua.dart';

final _favoritesProvider = FutureProvider<List<Dua>>((ref) async {
  return ref
      .watch(duaRepositoryProvider)
      .getDuas(
        const DuaFilter(
          favoritesOnly: true,
          sortOrder: DuaSortOrder.recentlyUpdated,
          limit: 100,
        ),
      );
});

/// Displays Duas marked as favorite (`favoritesOnly: true`).
class FavoritesScreen extends ConsumerWidget {
  const FavoritesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final favoritesAsync = ref.watch(_favoritesProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Favorites')),
      body: favoritesAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => ErrorStateView(
          message: error.toString(),
          onRetry: () => ref.invalidate(_favoritesProvider),
        ),
        data: (duas) {
          if (duas.isEmpty) {
            return const EmptyStateView(
              icon: Icons.favorite_border_rounded,
              title: 'No favorites yet',
              subtitle:
                  'Tap the heart icon on any Dua to keep it close at hand.',
            );
          }
          return RefreshIndicator(
            onRefresh: () async => ref.invalidate(_favoritesProvider),
            child: ListView.separated(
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
                    ref.invalidate(_favoritesProvider);
                    ref.invalidate(duaListProvider);
                    ref.invalidate(duaDetailProvider(dua.id));
                  },
                );
              },
            ),
          );
        },
      ),
    );
  }
}
