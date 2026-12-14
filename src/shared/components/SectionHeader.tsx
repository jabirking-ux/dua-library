import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/shared/theme/ThemeProvider';
import { SPACING, TYPOGRAPHY } from '@/shared/theme/tokens';
import { SvgIcon, SvgIconName } from './SvgIcon';

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  icon?: SvgIconName;
  rightElement?: React.ReactNode;
}

export function SectionHeader({
  title,
  subtitle,
  icon,
  rightElement,
}: SectionHeaderProps) {
  const { colors } = useTheme();

  return (
    <View style={styles.container}>
      <View style={styles.left}>
        {icon ? (
          <View
            style={[
              styles.iconWrap,
              { backgroundColor: colors.accentSoft },
            ]}
          >
            <SvgIcon name={icon} size={18} color={colors.accent} />
          </View>
        ) : null}
        <View>
          <Text
            style={[styles.title, { color: colors.textPrimary }]}
            accessibilityRole="header"
          >
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      {rightElement}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...TYPOGRAPHY.headline,
  },
  subtitle: {
    ...TYPOGRAPHY.caption,
    marginTop: 2,
  },
});
