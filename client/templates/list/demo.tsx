import React, { useState, useCallback } from "react";
import { Alert, Platform } from "react-native";
import { Avatar } from "@mrmeg/expo-ui/components/Avatar";
import { Badge } from "@mrmeg/expo-ui/components/Badge";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@mrmeg/expo-ui/components/Item";
import { ListScreen } from "./Screen";

interface Contact {
  id: string;
  name: string;
  role: string;
  status: "online" | "offline" | "away";
}

const STATUS_TONE = { online: "success", away: "warning", offline: "neutral" } as const;

const STATUS_LABEL: Record<Contact["status"], string> = {
  online: "Online",
  away: "Away",
  offline: "Offline",
};

const ALL_CONTACTS: Contact[] = [
  { id: "1", name: "Emma Wilson", role: "Engineering lead", status: "online" },
  { id: "2", name: "James Chen", role: "Product designer", status: "online" },
  { id: "3", name: "Sofia Rodriguez", role: "Frontend developer", status: "away" },
  { id: "4", name: "Liam Patel", role: "Backend engineer", status: "offline" },
  { id: "5", name: "Olivia Kim", role: "UX researcher", status: "online" },
  { id: "6", name: "Noah Thompson", role: "DevOps engineer", status: "offline" },
  { id: "7", name: "Ava Martinez", role: "Data scientist", status: "away" },
  { id: "8", name: "Ethan Brown", role: "Mobile developer", status: "online" },
];

function showAlert(msg: string) {
  if (Platform.OS === "web") {
    window.alert(msg);
  } else {
    Alert.alert(msg);
  }
}

export default function ScreenListDemo() {
  const [contacts, setContacts] = useState(ALL_CONTACTS);
  const [refreshing, setRefreshing] = useState(false);

  const handleSearch = useCallback((query: string) => {
    if (!query) {
      setContacts(ALL_CONTACTS);
      return;
    }
    const lower = query.toLowerCase();
    setContacts(
      ALL_CONTACTS.filter(
        (c) => c.name.toLowerCase().includes(lower) || c.role.toLowerCase().includes(lower)
      )
    );
  }, []);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => {
      setContacts(ALL_CONTACTS);
      setRefreshing(false);
    }, 1000);
  }, []);

  // Kit rows: the avatar's initials tell people apart, and the badge is the
  // one status signal. The list draws no hairlines of its own, so each row
  // draws one under itself except the last.
  const renderItem = (item: Contact, index: number) => (
    <Item
      onPress={() => showAlert(item.name)}
      accessibilityLabel={`${item.name}, ${item.role}, ${STATUS_LABEL[item.status]}`}
      separator={index < contacts.length - 1}
    >
      <ItemMedia>
        <Avatar name={item.name} size={40} />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{item.name}</ItemTitle>
        <ItemDescription>{item.role}</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Badge variant="tinted" tone={STATUS_TONE[item.status]}>
          {STATUS_LABEL[item.status]}
        </Badge>
      </ItemActions>
    </Item>
  );

  return (
    <ListScreen
      data={contacts}
      renderItem={renderItem}
      keyExtractor={(item) => item.id}
      searchable
      searchPlaceholder="Search contacts"
      onSearch={handleSearch}
      onRefresh={handleRefresh}
      refreshing={refreshing}
      emptyIcon="users"
      emptyTitle="No contacts found"
      emptyDescription="Try a different name or role."
    />
  );
}
