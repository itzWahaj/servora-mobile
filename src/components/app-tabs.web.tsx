import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import { Pressable, View, StyleSheet, Text } from 'react-native';
import {
  Home,
  UtensilsCrossed,
  ShoppingBag,
  Clock,
  User,
} from 'lucide-react-native';
import { useCartStore } from '@/stores/useCartStore';
import { useOrderStore } from '@/stores/useOrderStore';

export default function AppTabs() {
  const itemCount = useCartStore((s) => s.getItemCount());
  const activeOrder = useOrderStore((s) => s.activeOrder);

  return (
    <Tabs>
      <TabSlot style={{ height: '100%', flex: 1 }} />
      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="home" href="/" asChild>
            <TabButton icon={Home} label="Home" />
          </TabTrigger>

          <TabTrigger name="menu" href="/menu" asChild>
            <TabButton icon={UtensilsCrossed} label="Menu" />
          </TabTrigger>

          <TabTrigger name="cart" href="/cart" asChild>
            <TabButton
              icon={ShoppingBag}
              label="Cart"
              badge={itemCount > 0 ? itemCount : undefined}
            />
          </TabTrigger>

          <TabTrigger name="orders" href="/orders" asChild>
            <TabButton
              icon={Clock}
              label="Orders"
              dot={!!activeOrder}
            />
          </TabTrigger>

          <TabTrigger name="profile" href="/profile" asChild>
            <TabButton icon={User} label="Profile" />
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

interface TabButtonProps extends TabTriggerSlotProps {
  icon: typeof Home;
  label: string;
  badge?: number;
  dot?: boolean;
}

import React from 'react';

export const TabButton = React.forwardRef<any, TabButtonProps>(
  function TabButton(
    { icon: Icon, label, badge, dot, isFocused, ...props },
    ref
  ) {
    return (
      <Pressable
        ref={ref}
        {...props}
        style={({ pressed }) => [
          styles.tabButton,
          isFocused && styles.tabButtonActive,
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.iconContainer}>
          <Icon
            size={18}
            color={isFocused ? '#3A2018' : '#806D63'}
            strokeWidth={isFocused ? 2.5 : 2}
          />
          {badge !== undefined && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{badge}</Text>
            </View>
          )}
          {dot && <View style={styles.dot} />}
        </View>
        <Text
          style={[
            styles.tabLabel,
            {
              color: isFocused ? '#3A2018' : '#806D63',
              fontWeight: isFocused ? '700' : '500',
            },
          ]}
        >
          {label}
        </Text>
        {isFocused && <View style={styles.indicator} />}
      </Pressable>
    );
  }
);

export function CustomTabList(props: TabListProps) {
  return (
    <View {...props} style={styles.tabListContainer}>
      <View style={styles.innerContainer}>
        {props.children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabListContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingBottom: 16,
    alignItems: 'center',
    zIndex: 50,
  },
  innerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
    maxWidth: 500,
    backgroundColor: '#FFFFFF',
    borderColor: '#E9DED5',
    borderWidth: 1,
    borderRadius: 28,
    paddingVertical: 8,
    paddingHorizontal: 8,
    shadowColor: '#3A2018',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: 20,
    gap: 2,
    position: 'relative',
  },
  tabButtonActive: {
    backgroundColor: '#F5EDE4',
  },
  iconContainer: {
    position: 'relative',
  },
  tabLabel: {
    fontSize: 10,
    letterSpacing: 0.2,
  },
  indicator: {
    position: 'absolute',
    bottom: 2,
    width: 16,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#D9A51C',
  },
  badge: {
    position: 'absolute',
    top: -5,
    right: -10,
    backgroundColor: '#D9362B',
    borderRadius: 9,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },
  dot: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#4D8A35',
  },
  pressed: {
    opacity: 0.7,
  },
});
