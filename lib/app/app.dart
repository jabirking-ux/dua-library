import 'package:flutter/material.dart';

import '../constants/app_constants.dart' show AppConstants;
import 'router/app_router.dart';
import 'theme/app_theme.dart';

/// Root widget for the Dua Library application.
class DuaLibraryApp extends StatelessWidget {
  const DuaLibraryApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      title: AppConstants.appName,
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      themeMode: ThemeMode.system,
      routerConfig: appRouter,
    );
  }
}
